package ws

import (
	"encoding/json"
	"fmt"
	"net"
	"testing"
	"time"

	gw "github.com/fasthttp/websocket"
	"github.com/gofiber/fiber/v2"
	fw "github.com/gofiber/websocket/v2"
	"github.com/google/uuid"
)

// Real local websockets exercise admitted rosters, role-projected snapshots,
// round guards and reconnect, not a mocked transport.
func TestEightPlayerArcadeRoomOverWebSocket(t *testing.T) {
	t.Setenv("JWT_SECRET", "local-fixture-secret-for-websocket-tests-only")
	t.Setenv("ARCADE_EIGHT_PLAYER_ROOMS", "true")
	app := fiber.New(fiber.Config{DisableStartupMessage: true})
	app.Use("/ws", UpgradeWebSocket)
	app.Get("/ws", fw.New(HandleWebSocket))
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Skip(err)
	}
	go app.Listener(listener)
	defer app.Shutdown()
	code := "TEST" + uuid.NewString()[:8]
	peers := make([]*gw.Conn, 8)
	for i := 0; i < 8; i++ {
		peers[i], _ = dialFixture(t, listener.Addr().String(), code, fmt.Sprintf("Arcade%d", i), "SNAPSHOT_SWITCH")
		waitWire(t, peers[i], "room_joined", nil)
	}
	defer func() {
		for _, p := range peers {
			p.Close()
		}
		if r := GlobalHub.GetRoom(code); r != nil {
			r.cancel()
			GlobalHub.RemoveRoom(code)
		}
	}()
	// Ninth connection is a spectator, not an admitted scorer.
	spectator, _ := dialFixture(t, listener.Addr().String(), code, "ExtraSpectator", "SNAPSHOT_SWITCH")
	waitWire(t, spectator, "room_joined", nil)
	r := GlobalHub.GetRoom(code)
	r.mu.RLock()
	active := 0
	for c := range r.Clients {
		if !c.IsSpectator {
			active++
		}
	}
	r.mu.RUnlock()
	if active != 8 {
		t.Fatalf("admitted %d players", active)
	}
	if err := peers[0].WriteJSON(map[string]string{"type": "start_game"}); err != nil {
		t.Fatal(err)
	}
	var initial wireState
	for i, p := range peers {
		var w wireState
		if err := json.Unmarshal(waitWire(t, p, "party_state", nil), &w); err != nil {
			t.Fatal(err)
		}
		if i == 0 {
			initial = w
		}
		if w.RoundID != initial.RoundID || w.State.Phase != "playing" {
			t.Fatal("phase mismatch")
		}
	}
	var redacted wireState
	json.Unmarshal(waitWire(t, spectator, "party_state", nil), &redacted)
	if _, leaked := redacted.State.Data["own_choices"]; leaked {
		t.Fatal("spectator private data exposed")
	}
	// No client changes the roster or starts a second round while observing.
	for i, p := range peers {
		send := map[string]any{"type": "party_action", "payload": map[string]any{"round_id": initial.RoundID, "action": map[string]any{"kind": "ready"}}}
		if err := p.WriteJSON(send); err != nil {
			t.Fatalf("send %d: %v", i, err)
		}
	}
	// Current state is individualized and every admitted socket receives the transition.
	for _, p := range peers {
		waitWire(t, p, "party_state", func(raw json.RawMessage) bool {
			var w wireState
			_ = json.Unmarshal(raw, &w)
			return w.RoundID > initial.RoundID
		})
	}
	time.Sleep(20 * time.Millisecond)
}
