// Actual local WebSocket transport audit for Room Service and Court. No
// production services. Reveal pauses are fast-forwarded via the room's
// existing authoritative phase-advance helper to fit a regression test.
package ws

import (
	"briworld/internal/domain"
	"briworld/internal/party"
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"net/url"
	"strconv"
	"testing"
	"time"

	gw "github.com/fasthttp/websocket"
	"github.com/gofiber/fiber/v2"
	fw "github.com/gofiber/websocket/v2"
	"github.com/google/uuid"
)

type socialSocketSeat struct {
	name, token string
	conn        *gw.Conn
}

func socialSocketRoom(t *testing.T, mode string, n int) (string, string, []socialSocketSeat) {
	t.Helper()
	t.Setenv("JWT_SECRET", "local-fixture-secret-for-websocket-tests-only")
	app := fiber.New(fiber.Config{DisableStartupMessage: true})
	app.Use("/ws", UpgradeWebSocket)
	app.Get("/ws", fw.New(HandleWebSocket))
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Skipf("local network unavailable: %v", err)
	}
	go app.Listener(listener)
	code := "SOC" + uuid.NewString()[:8]
	addr := listener.Addr().String()
	t.Cleanup(func() {
		if room := GlobalHub.GetRoom(code); room != nil {
			room.cancel()
			GlobalHub.RemoveRoom(code)
		}
		_ = app.Shutdown()
	})
	seats := make([]socialSocketSeat, n)
	for i := range seats {
		name := fmt.Sprintf("SocGuest%d", i)
		c, token := dialFixture(t, addr, code, name, mode)
		seats[i] = socialSocketSeat{name, token, c}
		waitWire(t, c, "room_joined", nil)
	}
	waitWire(t, seats[0].conn, "room_update", func(raw json.RawMessage) bool {
		var f struct {
			Count int `json:"current_count"`
		}
		json.Unmarshal(raw, &f)
		return f.Count == n
	})
	if err := seats[0].conn.WriteJSON(map[string]string{"type": "start_game"}); err != nil {
		t.Fatal(err)
	}
	return code, addr, seats
}
func socialSocketState(t *testing.T, conn *gw.Conn, round int, stage string) wireState {
	t.Helper()
	raw := waitWire(t, conn, "party_state", func(raw json.RawMessage) bool {
		var s wireState
		json.Unmarshal(raw, &s)
		return s.State.Round == round && s.State.Data["stage"] == stage
	})
	var result wireState
	if err := json.Unmarshal(raw, &result); err != nil {
		t.Fatal(err)
	}
	return result
}
func socialSocketAction(t *testing.T, seat socialSocketSeat, epoch uint64, action party.Action) {
	t.Helper()
	// The test fast-forwards reveal timers, so pace actions to exercise the
	// normal token bucket instead of artificially disabling production limits.
	time.Sleep(210 * time.Millisecond)
	if err := seat.conn.WriteJSON(map[string]any{"type": "party_action", "payload": map[string]any{"round_id": epoch, "action": action}}); err != nil {
		t.Fatal(err)
	}
}
func socialSocketWaitLocked(t *testing.T, seat socialSocketSeat, round int, stage string) wireState {
	t.Helper()
	raw := waitWire(t, seat.conn, "party_state", func(raw json.RawMessage) bool {
		var s wireState
		json.Unmarshal(raw, &s)
		if s.State.Round != round || s.State.Data["stage"] != stage {
			return false
		}
		for _, p := range s.State.Locked {
			if p == seat.name {
				return true
			}
		}
		return false
	})
	var s wireState
	json.Unmarshal(raw, &s)
	return s
}
func socialSocketRejoin(t *testing.T, addr, code, mode string, seat *socialSocketSeat, round int, stage string) wireState {
	t.Helper()
	seat.conn.Close()
	params := url.Values{"room": {code}, "username": {seat.name}, "session": {uuid.NewString()}, "mode": {mode}, "type": {"PRIVATE"}, "guest_token": {seat.token}, "join_existing": {"true"}}
	c, _, err := gw.DefaultDialer.Dial("ws://"+addr+"/ws?"+params.Encode(), http.Header{"Origin": {"http://localhost:5173"}})
	if err != nil {
		t.Fatal(err)
	}
	seat.conn = c
	t.Cleanup(func() { c.Close() })
	waitWire(t, c, "room_joined", nil)
	return socialSocketWaitLocked(t, *seat, round, stage)
}
func socialSocketNext(t *testing.T, code string, epoch uint64) {
	t.Helper()
	r := GlobalHub.GetRoom(code)
	if r == nil {
		t.Fatal("room disappeared")
	}
	r.advanceParty(epoch)
}
func socialSocketDone(t *testing.T, conn *gw.Conn) {
	t.Helper()
	raw := waitWire(t, conn, "party_state", func(raw json.RawMessage) bool {
		var s wireState
		json.Unmarshal(raw, &s)
		return s.State.Phase == "done"
	})
	var last wireState
	json.Unmarshal(raw, &last)
	var public struct {
		RoundID uint64 `json:"round_id"`
	}
	json.Unmarshal(waitWire(t, conn, "game_completed", nil), &public)
	if last.RoundID != public.RoundID {
		t.Fatal("completion epoch differs from done")
	}
}

type socialSupply struct{ ID, Ingredient string }
type socialTicket struct{ Recipe []string }
type socialDelivery struct{ ID, Ingredient, To string }

func socialDecode[T any](value any) T {
	var result T
	raw, _ := json.Marshal(value)
	json.Unmarshal(raw, &result)
	return result
}
func socialSocketSolve(t *testing.T, frames []wireState) [][]string {
	t.Helper()
	n := len(frames)
	type unit struct {
		chef int
		item socialSupply
	}
	type need struct {
		chef       int
		ingredient string
	}
	units := []unit{}
	needs := []need{}
	k := 0
	for i, f := range frames {
		recipe := socialDecode[socialTicket](f.State.Data["ticket"]).Recipe
		k = len(recipe)
		for _, v := range recipe {
			needs = append(needs, need{i, v})
		}
		for _, item := range socialDecode[[]socialSupply](f.State.Data["supply"]) {
			units = append(units, unit{i, item})
		}
	}
	pantryBase := 1
	unitBase := pantryBase + n
	needBase := unitBase + len(units)
	sink := needBase + len(needs)
	caps := make([][]int, sink+1)
	for i := range caps {
		caps[i] = make([]int, sink+1)
	}
	for i := 0; i < n; i++ {
		caps[0][pantryBase+i] = k
	}
	for i, u := range units {
		caps[pantryBase+u.chef][unitBase+i] = 1
		for j, v := range needs {
			if u.item.Ingredient == v.ingredient {
				caps[unitBase+i][needBase+j] = 1
			}
		}
	}
	for i := range needs {
		caps[needBase+i][sink] = 1
	}
	flow := 0
	for {
		prev := make([]int, sink+1)
		for i := range prev {
			prev[i] = -1
		}
		prev[0] = 0
		q := []int{0}
		for len(q) > 0 && prev[sink] < 0 {
			a := q[0]
			q = q[1:]
			for b, cap := range caps[a] {
				if cap > 0 && prev[b] < 0 {
					prev[b] = a
					q = append(q, b)
				}
			}
		}
		if prev[sink] < 0 {
			break
		}
		for b := sink; b != 0; {
			a := prev[b]
			caps[a][b]--
			caps[b][a]++
			b = a
		}
		flow++
	}
	if flow != n*k {
		t.Fatal("unreachable recipe route")
	}
	routes := make([][]string, n)
	for i, u := range units {
		for j, v := range needs {
			if caps[needBase+j][unitBase+i] > 0 {
				routes[u.chef] = append(routes[u.chef], u.item.ID+":"+strconv.Itoa(v.chef))
			}
		}
	}
	return routes
}

func TestRoomServiceFourWavesOverRealSocketsReconnect(t *testing.T) {
	code, addr, seats := socialSocketRoom(t, "ROOM_SERVICE", 3)
	for wave := 1; wave <= 4; wave++ {
		frames := make([]wireState, len(seats))
		for i, s := range seats {
			frames[i] = socialSocketState(t, s.conn, wave, "dispatch")
		}
		routes := socialSocketSolve(t, frames)
		epoch := frames[0].RoundID
		for _, s := range seats {
			socialSocketAction(t, s, epoch, party.Action{Kind: "call_all"})
		}
		for i, s := range seats {
			socialSocketAction(t, s, epoch, party.Action{Kind: "dispatch", Choices: routes[i]})
			if i == 0 && wave == 1 {
				socialSocketWaitLocked(t, s, wave, "dispatch")
				rejoined := socialSocketRejoin(t, addr, code, "ROOM_SERVICE", &seats[i], wave, "dispatch")
				if rejoined.RoundID != epoch || len(socialDecode[[]socialDelivery](rejoined.State.Data["sent"])) != len(routes[i]) {
					t.Fatal("locked dispatch lost on reconnect")
				}
			}
		}
		var plateEpoch uint64
		for i, s := range seats {
			state := socialSocketState(t, s.conn, wave, "plate")
			plateEpoch = state.RoundID
			if plateEpoch <= epoch {
				t.Fatal("plate reused dispatch epoch")
			}
			deliveries := socialDecode[[]socialDelivery](state.State.Data["deliveries"])
			if len(deliveries) != len(routes[i]) {
				t.Fatalf("%s got %d portions", s.name, len(deliveries))
			}
			ids := []string{}
			for _, v := range deliveries {
				if v.To != s.name {
					t.Fatal("delivery leak")
				}
				ids = append(ids, v.ID)
			}
			socialSocketAction(t, s, plateEpoch, party.Action{Kind: "plate", Choices: ids})
		}
		var revealEpoch uint64
		for _, s := range seats {
			result := socialSocketState(t, s.conn, wave, "results")
			revealEpoch = result.RoundID
			if result.State.Scores[s.name] != wave*100 || result.State.Data["total_correct"].(float64) != float64(wave*len(seats)) || result.State.Data["total_waste"].(float64) != 0 {
				t.Fatalf("bad service score %+v", result.State.Scores)
			}
		}
		socialSocketNext(t, code, revealEpoch)
	}
	socialSocketDone(t, seats[0].conn)
	r := GlobalHub.GetRoom(code)
	r.mu.RLock()
	defer r.mu.RUnlock()
	if r.GameState.Status != domain.RoomCompleted {
		t.Fatal("room not complete")
	}
}
func TestCourtFourCasesOverRealSocketsReconnect(t *testing.T) {
	code, addr, seats := socialSocketRoom(t, "COURT_OF_NONSENSE", 4)
	for round := 1; round <= 4; round++ {
		frames := make([]wireState, len(seats))
		advocates, jury := []int{}, []int{}
		for i, s := range seats {
			frame := socialSocketState(t, s.conn, round, "argument")
			frames[i] = frame
			if frame.State.Data["role"] == "jury" {
				jury = append(jury, i)
				if frame.State.Data["evidence"] != nil || frame.State.Data["framing"] != nil {
					t.Fatal("juror got private cards")
				}
			} else {
				advocates = append(advocates, i)
			}
		}
		if len(advocates) != 2 || len(jury) != 2 {
			t.Fatal("bad roster")
		}
		epoch := frames[0].RoundID
		for index, i := range advocates {
			evidence := socialDecode[[]string](frames[i].State.Data["evidence"])
			framing := socialDecode[[]string](frames[i].State.Data["framing"])
			socialSocketAction(t, seats[i], epoch, party.Action{Kind: "argue", Choices: []string{evidence[0], framing[1]}, Text: "An excellent fictional dilemma."})
			if index == 0 && round == 1 {
				socialSocketWaitLocked(t, seats[i], round, "argument")
				joined := socialSocketRejoin(t, addr, code, "COURT_OF_NONSENSE", &seats[i], round, "argument")
				if joined.RoundID != epoch || joined.State.Data["my_argument"] == nil {
					t.Fatal("locked counsel draft not restored")
				}
			}
		}
		var voteEpoch uint64
		for i, index := range jury {
			frame := socialSocketState(t, seats[index].conn, round, "vote")
			voteEpoch = frame.RoundID
			if voteEpoch <= epoch {
				t.Fatal("vote reused argument epoch")
			}
			var advocatesPublic []string = socialDecode[[]string](frame.State.Data["advocates"])
			if len(advocatesPublic) != 2 || advocatesPublic[0] != "Counsel A" || advocatesPublic[1] != "Counsel B" {
				t.Fatal("counsel leaked")
			}
			side := "B"
			if round%2 == 1 && i == 0 {
				side = "A"
			}
			socialSocketAction(t, seats[index], voteEpoch, party.Action{Kind: "vote", Choice: side, Number: i})
		}
		var revealEpoch uint64
		for _, s := range seats {
			verdict := socialSocketState(t, s.conn, round, "verdict")
			revealEpoch = verdict.RoundID
			result := socialDecode[struct {
				Verdict string `json:"verdict"`
				SideA   int    `json:"side_a"`
				SideB   int    `json:"side_b"`
			}](verdict.State.Data["result"])
			expected := "B"
			if round%2 == 1 {
				expected = "tie"
			}
			if result.Verdict != expected || result.SideA+result.SideB != 2 {
				t.Fatalf("unexpected vote result %+v", result)
			}
		}
		socialSocketNext(t, code, revealEpoch)
	}
	socialSocketDone(t, seats[0].conn)
}
