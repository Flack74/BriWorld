//go:build linux

package ws

import (
	"encoding/json"
	"fmt"
	"net"
	"os"
	"runtime"
	"sort"
	"sync"
	"sync/atomic"
	"syscall"
	"testing"
	"time"

	gw "github.com/fasthttp/websocket"
	"github.com/gofiber/fiber/v2"
	fw "github.com/gofiber/websocket/v2"
	"github.com/google/uuid"
)

type loadWireState struct {
	wireState
	Version uint64 `json:"version"`
}
type loadEvent struct {
	state loadWireState
	at    time.Time
	err   error
}
type loadPeer struct {
	conn   *gw.Conn
	events chan loadEvent
	tx, rx atomic.Uint64
}
type loadRoom struct {
	code           string
	peers          []*loadPeer
	epoch, version uint64
	objects        []string
}

func loadCPUTime() time.Duration {
	var usage syscall.Rusage
	_ = syscall.Getrusage(syscall.RUSAGE_SELF, &usage)
	return time.Duration(usage.Utime.Sec+usage.Stime.Sec)*time.Second +
		time.Duration(usage.Utime.Usec+usage.Stime.Usec)*time.Microsecond
}

func loadReader(p *loadPeer, done <-chan struct{}, readers *sync.WaitGroup) {
	defer readers.Done()
	defer close(p.events)
	push := func(e loadEvent) bool {
		select {
		case p.events <- e:
			return true
		case <-done:
			return false
		}
	}
	_ = p.conn.SetReadDeadline(time.Time{})
	for {
		_, raw, err := p.conn.ReadMessage()
		at := time.Now()
		if err != nil {
			push(loadEvent{err: err})
			return
		}
		p.rx.Add(uint64(len(raw)))
		var envelope struct {
			Type    string          `json:"type"`
			Payload json.RawMessage `json:"payload"`
		}
		if err := json.Unmarshal(raw, &envelope); err != nil {
			push(loadEvent{err: err})
			return
		}
		switch envelope.Type {
		case "party_error":
			if !push(loadEvent{err: fmt.Errorf("server rejected action: %s", envelope.Payload)}) {
				return
			}
		case "party_state":
			var state loadWireState
			if err := json.Unmarshal(envelope.Payload, &state); err != nil {
				push(loadEvent{err: err})
				return
			}
			if !push(loadEvent{state: state, at: at}) {
				return
			}
		}
	}
}

func loadReceive(p *loadPeer, timeout <-chan time.Time) (loadEvent, error) {
	select {
	case <-timeout:
		return loadEvent{}, fmt.Errorf("timed out awaiting personalized update")
	case ev, ok := <-p.events:
		if !ok {
			return loadEvent{}, fmt.Errorf("reader stopped")
		}
		return ev, ev.err
	}
}

// Measures an intentionally synchronized burst of actual WebSocket clients.
// The timestamp is the common action dispatch barrier, so latency includes
// client scheduling and decoding. Every recipient must receive every
// consecutive personalized snapshot; phase transition is counted separately.
func loadBurst(rooms []*loadRoom, kind string, transition bool) ([]time.Duration, error) {
	start := time.Now()
	type result struct {
		latencies []time.Duration
		err       error
	}
	results := make(chan result, len(rooms))
	for _, room := range rooms {
		go func(room *loadRoom) {
			n := len(room.peers)
			var writes sync.WaitGroup
			writeErrs := make(chan error, n)
			for _, peer := range room.peers {
				writes.Add(1)
				go func(p *loadPeer) {
					defer writes.Done()
					action := map[string]any{"kind": kind}
					if kind == "pin" {
						action["choice"] = room.objects[0]
					}
					if kind == "lock" {
						action["choices"] = room.objects[:2]
					}
					raw, err := json.Marshal(map[string]any{"type": "party_action", "payload": map[string]any{"round_id": room.epoch, "action": action}})
					if err == nil {
						_ = p.conn.SetWriteDeadline(time.Now().Add(5 * time.Second))
						err = p.conn.WriteMessage(gw.TextMessage, raw)
					}
					if err != nil {
						writeErrs <- err
						return
					}
					p.tx.Add(uint64(len(raw)))
				}(peer)
			}
			writes.Wait()
			close(writeErrs)
			for err := range writeErrs {
				results <- result{err: err}
				return
			}
			latencies := make([]time.Duration, 0, n*n)
			timer := time.NewTimer(8 * time.Second)
			defer timer.Stop()
			for _, peer := range room.peers {
				for i := 1; i <= n; i++ {
					ev, err := loadReceive(peer, timer.C)
					if err != nil {
						results <- result{err: err}
						return
					}
					if ev.state.RoundID != room.epoch || ev.state.Version != room.version+uint64(i) {
						results <- result{err: fmt.Errorf("%s: missed/out-of-order state; epoch/version %d/%d want %d/%d", kind, ev.state.RoundID, ev.state.Version, room.epoch, room.version+uint64(i))}
						return
					}
					latencies = append(latencies, ev.at.Sub(start))
				}
				if transition {
					ev, err := loadReceive(peer, timer.C)
					if err != nil {
						results <- result{err: err}
						return
					}
					if ev.state.RoundID != room.epoch+1 || ev.state.Version != 1 {
						results <- result{err: fmt.Errorf("%s: missing transition; epoch/version %d/%d", kind, ev.state.RoundID, ev.state.Version)}
						return
					}
					latencies = append(latencies, ev.at.Sub(start))
					if kind == "ready" {
						if ev.state.State.Data["stage"] != "find" {
							results <- result{err: fmt.Errorf("expected find stage")}
							return
						}
					}
					if kind == "lock" && ev.state.State.Phase != "reveal" {
						results <- result{err: fmt.Errorf("expected reveal phase")}
						return
					}
				}
			}
			room.version += uint64(n)
			if transition {
				room.epoch++
				room.version = 1
			}
			results <- result{latencies: latencies}
		}(room)
	}
	var all []time.Duration
	var firstErr error
	for range rooms {
		r := <-results
		all = append(all, r.latencies...)
		if r.err != nil && firstErr == nil {
			firstErr = r.err
		}
	}
	return all, firstErr
}

// Opt in with BRIWORLD_LOCAL_LOAD=1 go test ./internal/ws -run TestArcadeLocalSocketLoad -v -count=1.
// The fixture binds loopback only, uses guest JWTs, and includes no database or
// Redis. Process CPU/RSS include test peers as well as the server. This is not
// a Render-quota simulation, nor a production capacity certification.
func TestArcadeLocalSocketLoad(t *testing.T) {
	if os.Getenv("BRIWORLD_LOCAL_LOAD") != "1" {
		t.Skip("opt-in local load test")
	}
	t.Setenv("JWT_SECRET", "local-fixture-secret-for-websocket-tests-only")
	t.Setenv("ARCADE_EIGHT_PLAYER_ROOMS", "true")
	for _, size := range []int{1, 5, 10, 20} {
		t.Run(fmt.Sprintf("%drooms", size), func(t *testing.T) {
			app := fiber.New(fiber.Config{DisableStartupMessage: true})
			app.Use("/ws", UpgradeWebSocket)
			app.Get("/ws", fw.New(HandleWebSocket))
			listener, err := net.Listen("tcp", "127.0.0.1:0")
			if err != nil {
				t.Fatal(err)
			}
			go app.Listener(listener)
			var rooms []*loadRoom
			done := make(chan struct{})
			var readers sync.WaitGroup
			defer func() {
				close(done)
				for _, r := range rooms {
					for _, p := range r.peers {
						p.conn.Close()
					}
					if room := GlobalHub.GetRoom(r.code); room != nil {
						room.cancel()
						GlobalHub.RemoveRoom(r.code)
					}
				}
				readers.Wait()
				_ = app.Shutdown()
			}()
			runtime.GC()
			var baseline runtime.MemStats
			runtime.ReadMemStats(&baseline)
			for j := 0; j < size; j++ {
				room := &loadRoom{code: "LOAD" + uuid.NewString()[:8]}
				rooms = append(rooms, room)
				for i := 0; i < 8; i++ {
					conn, _ := dialFixture(t, listener.Addr().String(), room.code, fmt.Sprintf("Player%d", i), "SNAPSHOT_SWITCH")
					waitWire(t, conn, "room_joined", nil)
					p := &loadPeer{conn: conn, events: make(chan loadEvent, 128)}
					room.peers = append(room.peers, p)
					readers.Add(1)
					go loadReader(p, done, &readers)
				}
			}
			for _, room := range rooms {
				if err := room.peers[0].conn.WriteJSON(map[string]string{"type": "start_game"}); err != nil {
					t.Fatal(err)
				}
			}
			for _, room := range rooms {
				for _, p := range room.peers {
					timer := time.NewTimer(8 * time.Second)
					ev, err := loadReceive(p, timer.C)
					timer.Stop()
					if err != nil {
						t.Fatal(err)
					}
					if ev.state.State.Phase != "playing" {
						t.Fatal("not playing")
					}
					if room.epoch == 0 {
						room.epoch, room.version = ev.state.RoundID, ev.state.Version
						objs, ok := ev.state.State.Data["objects"].([]any)
						if !ok || len(objs) < 2 {
							t.Fatal("scene missing")
						}
						for _, v := range objs {
							room.objects = append(room.objects, v.(map[string]any)["id"].(string))
						}
					} else if ev.state.RoundID != room.epoch || ev.state.Version != room.version {
						t.Fatal("initial state mismatch")
					}
				}
			}
			var beforeTX, beforeRX uint64
			for _, r := range rooms {
				for _, p := range r.peers {
					beforeTX += p.tx.Load()
					beforeRX += p.rx.Load()
				}
			}
			begin, cpu := time.Now(), loadCPUTime()
			var all []time.Duration
			for i, phase := range []string{"ready", "pin", "lock"} {
				if i > 0 {
					time.Sleep(500 * time.Millisecond)
				}
				latencies, err := loadBurst(rooms, phase, phase != "pin")
				if err != nil {
					t.Fatal(err)
				}
				all = append(all, latencies...)
			}
			elapsed, used := time.Since(begin), loadCPUTime()-cpu
			var tx, rx uint64
			for _, r := range rooms {
				for _, p := range r.peers {
					tx += p.tx.Load()
					rx += p.rx.Load()
				}
			}
			sort.Slice(all, func(i, j int) bool { return all[i] < all[j] })
			var mem runtime.MemStats
			runtime.ReadMemStats(&mem)
			var usage syscall.Rusage
			_ = syscall.Getrusage(syscall.RUSAGE_SELF, &usage)
			t.Logf("rooms=%d clients=%d actions=%d personalized=%d p95=%s max=%s; wall=%s CPU=%s; heap=%.2fMiB baseline=%.2fMiB RSS_peak=%.2fMiB inbound=%dB outbound=%dB (JSON application payloads incl control updates, excludes wire framing); no missing/stale updates", size, size*8, size*8*3, len(all), all[(len(all)*95+99)/100-1], all[len(all)-1], elapsed, used, float64(mem.HeapAlloc)/(1024*1024), float64(baseline.HeapAlloc)/(1024*1024), float64(usage.Maxrss)/1024, tx-beforeTX, rx-beforeRX)
		})
	}
}
