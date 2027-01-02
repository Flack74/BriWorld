package ws

import (
	"briworld/internal/party"
	"encoding/json"
	"net"
	"net/http"
	"net/url"
	"testing"
	"time"

	gw "github.com/fasthttp/websocket"
	"github.com/gofiber/fiber/v2"
	fw "github.com/gofiber/websocket/v2"
	"github.com/google/uuid"
)

// Exercise the real transport and per-room lock, not concurrent calls to an
// Engine that intentionally lives under the owning room's mutex.
func TestTumblewoodRealSocketCollisionUndoReconnect(t *testing.T) {
	t.Setenv("JWT_SECRET", "local-fixture-secret-for-websocket-tests-only")
	app := fiber.New(fiber.Config{DisableStartupMessage: true})
	app.Use("/ws", UpgradeWebSocket)
	app.Get("/ws", fw.New(HandleWebSocket))
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Skipf("local network unavailable: %v", err)
	}
	go app.Listener(listener)
	defer app.Shutdown()
	room := "TW" + uuid.NewString()[:8]
	addr := listener.Addr().String()
	a, tokenA := dialFixture(t, addr, room, "RangerA", "TUMBLEWOOD")
	waitWire(t, a, "room_joined", nil)
	b, tokenB := dialFixture(t, addr, room, "RangerB", "TUMBLEWOOD")
	waitWire(t, b, "room_joined", nil)
	waitWire(t, a, "room_update", func(raw json.RawMessage) bool {
		var f struct {
			Count int `json:"current_count"`
		}
		json.Unmarshal(raw, &f)
		return f.Count == 2
	})
	defer func() {
		a.Close()
		b.Close()
		if r := GlobalHub.GetRoom(room); r != nil {
			r.cancel()
			GlobalHub.RemoveRoom(room)
		}
	}()
	if err = a.WriteJSON(map[string]string{"type": "start_game"}); err != nil {
		t.Fatal(err)
	}
	read := func(c *gw.Conn, pred func(wireState) bool) wireState {
		t.Helper()
		var got wireState
		waitWire(t, c, "party_state", func(raw json.RawMessage) bool { json.Unmarshal(raw, &got); return pred(got) })
		return got
	}
	first := read(a, func(s wireState) bool { return s.State.Phase == "playing" })
	read(b, func(s wireState) bool { return s.RoundID == first.RoundID })
	board := first.State.Data["board"].([]interface{})
	cells := []int{}
	for i, v := range board {
		if v == "grass" {
			cells = append(cells, i)
		}
	}
	getRevision := func(s wireState) int { return int(s.State.Data["revision"].(float64)) }
	send := func(c *gw.Conn, epoch uint64, action party.Action) error {
		return c.WriteJSON(map[string]any{"type": "party_action", "payload": map[string]any{"round_id": epoch, "action": action}})
	}
	// Competing placements must accept exactly one action, even from different
	// socket goroutines entering the room at effectively the same moment.
	done := make(chan error, 2)
	go func() { done <- send(a, first.RoundID, party.Action{Kind: "place", Choice: "tree", Number: cells[0]}) }()
	go func() { done <- send(b, first.RoundID, party.Action{Kind: "place", Choice: "bench", Number: cells[0]}) }()
	for i := 0; i < 2; i++ {
		if err = <-done; err != nil {
			t.Fatal(err)
		}
	}
	sa := read(a, func(s wireState) bool { return getRevision(s) == 1 })
	sb := read(b, func(s wireState) bool { return getRevision(s) == 1 })
	if sa.State.Data["budget_remaining"] != float64(15) || sb.State.Data["budget_remaining"] != float64(15) {
		t.Fatal("race consumed two pieces")
	}
	winner := sa.State.Data["last_move"].(map[string]interface{})["player"].(string)
	owner, other, ownerToken := a, b, tokenA
	if winner == "RangerB" {
		owner, other, ownerToken = b, a, tokenB
	}
	// The first contender's error can have arrived before the broadcast, so
	// verify the forbidden remove separately and confirm the board thereafter.
	if err = send(other, first.RoundID, party.Action{Kind: "remove", Number: cells[0]}); err != nil {
		t.Fatal(err)
	}
	waitWire(t, other, "party_error", func(raw json.RawMessage) bool {
		return string(raw) == `{"message":"you can only remove pieces you placed"}`
	})
	if err = send(other, first.RoundID, party.Action{Kind: "place", Choice: "path", Number: cells[1]}); err != nil {
		t.Fatal(err)
	}
	got := read(owner, func(s wireState) bool { return getRevision(s) == 2 })
	if got.State.Data["own_move"].(map[string]interface{})["revision"] != float64(1) {
		t.Fatal("personal move receipt lost after teammate action")
	}
	// Replacement socket uses the same authenticated identity and should recover
	// the canonical board/ownership, not a client-side reconstruction.
	owner.Close()
	q := url.Values{"room": {room}, "username": {winner}, "session": {uuid.NewString()}, "mode": {"TUMBLEWOOD"}, "type": {"PRIVATE"}, "guest_token": {ownerToken}}
	replacement, _, err := gw.DefaultDialer.Dial("ws://"+addr+"/ws?"+q.Encode(), http.Header{"Origin": {"http://localhost:5173"}})
	if err != nil {
		t.Fatal(err)
	}
	defer replacement.Close()
	rejoined := read(replacement, func(s wireState) bool { return s.RoundID == first.RoundID && getRevision(s) == 2 })
	if rejoined.State.Data["own_move"].(map[string]interface{})["revision"] != float64(1) {
		t.Fatal("reconnect lost receipt")
	}
	if err = send(replacement, first.RoundID, party.Action{Kind: "remove", Number: cells[0]}); err != nil {
		t.Fatal(err)
	}
	removed := read(other, func(s wireState) bool { return getRevision(s) == 3 })
	if removed.State.Data["board"].([]interface{})[cells[0]] != "grass" || removed.State.Data["budget_remaining"] != float64(15) {
		t.Fatal("undo did not restore one piece")
	}
	// The live deadline must reject an old action even before the timer callback.
	r := GlobalHub.GetRoom(room)
	r.mu.Lock()
	r.partyDeadline = time.Now().Add(-time.Millisecond)
	r.mu.Unlock()
	if err = send(other, first.RoundID, party.Action{Kind: "place", Choice: "flowers", Number: cells[2]}); err != nil {
		t.Fatal(err)
	}
	waitWire(t, other, "party_error", func(raw json.RawMessage) bool { return string(raw) == `{"message":"That round is no longer open."}` })
	r.advanceParty(first.RoundID)
	reveal := read(other, func(s wireState) bool { return s.State.Phase == "reveal" })
	if getRevision(reveal) != 3 {
		t.Fatal("expired action mutated board")
	}
}
