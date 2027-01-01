package ws

import (
	"briworld/internal/domain"
	"briworld/internal/game"
	"briworld/internal/party"
	"briworld/internal/utils"
	"encoding/json"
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

type wireState struct {
	RoundID uint64         `json:"round_id"`
	State   party.Snapshot `json:"state"`
}

func waitWire(t *testing.T, c *gw.Conn, kind string, filter func(json.RawMessage) bool) json.RawMessage {
	t.Helper()
	_ = c.SetReadDeadline(time.Now().Add(4 * time.Second))
	for {
		_, raw, e := c.ReadMessage()
		if e != nil {
			t.Fatalf("waiting for %s: %v", kind, e)
		}
		var event struct {
			Type    string
			Payload json.RawMessage
		}
		if json.Unmarshal(raw, &event) == nil && event.Type == kind && (filter == nil || filter(event.Payload)) {
			return event.Payload
		}
	}
}
func dialFixture(t *testing.T, addr, room, username string, modes ...string) (*gw.Conn, string) {
	t.Helper()
	secret := "local-fixture-secret-for-websocket-tests-only"
	token, e := utils.GenerateJWT(uuid.NewString(), username, "", guestKey(secret), 3600)
	if e != nil {
		t.Fatal(e)
	}
	mode := "SIGNAL_GARDEN"
	if len(modes) > 0 {
		mode = modes[0]
	}
	params := url.Values{"room": {room}, "username": {username}, "session": {uuid.NewString()}, "mode": {mode}, "type": {"PRIVATE"}, "guest_token": {token}}
	headers := http.Header{"Origin": {"http://localhost:5173"}}
	c, _, e := gw.DefaultDialer.Dial("ws://"+addr+"/ws?"+params.Encode(), headers)
	if e != nil {
		t.Fatal(e)
	}
	t.Cleanup(func() { c.Close() })
	return c, token
}
func TestTwoPlayerPartyOverRealWebSockets(t *testing.T) {
	t.Setenv("JWT_SECRET", "local-fixture-secret-for-websocket-tests-only")
	app := fiber.New(fiber.Config{DisableStartupMessage: true})
	app.Use("/ws", func(c *fiber.Ctx) error {
		if c.Get("Origin") != "http://localhost:5173" {
			return c.SendStatus(403)
		}
		return UpgradeWebSocket(c)
	})
	app.Get("/ws", fw.New(HandleWebSocket))
	listener, e := net.Listen("tcp", "127.0.0.1:0")
	if e != nil {
		t.Skipf("local network unavailable: %v", e)
	}
	go app.Listener(listener)
	defer app.Shutdown()
	room := "TEST" + uuid.NewString()[:8]
	a, _ := dialFixture(t, listener.Addr().String(), room, "TesterA")
	waitWire(t, a, "room_joined", nil)
	b, _ := dialFixture(t, listener.Addr().String(), room, "TesterB")
	waitWire(t, b, "room_joined", nil)
	waitWire(t, a, "room_update", func(raw json.RawMessage) bool {
		var f struct {
			Count int `json:"current_count"`
		}
		json.Unmarshal(raw, &f)
		return f.Count == 2
	})
	defer func() {
		if r := GlobalHub.GetRoom(room); r != nil {
			r.cancel()
			GlobalHub.RemoveRoom(room)
		}
		a.Close()
		b.Close()
	}()
	if e = a.WriteJSON(map[string]string{"type": "start_game"}); e != nil {
		t.Fatal(e)
	}
	var x, y wireState
	if e = json.Unmarshal(waitWire(t, a, "party_state", nil), &x); e != nil {
		t.Fatal(e)
	}
	if e = json.Unmarshal(waitWire(t, b, "party_state", nil), &y); e != nil {
		t.Fatal(e)
	}
	if x.RoundID != y.RoundID || x.State.Phase != "playing" || y.State.Phase != "playing" {
		t.Fatal("unmatched playing phase")
	}
	var tiles []string
	raw, _ := json.Marshal(x.State.Data["tiles"])
	json.Unmarshal(raw, &tiles)
	index := -1
	for i, v := range tiles {
		if (i%6 < 5 && i+1 < len(tiles) && tiles[i+1] == v) || (i+6 < len(tiles) && tiles[i+6] == v) {
			index = i
			break
		}
	}
	if index < 0 {
		t.Fatal("no valid group")
	}
	send := func(c *gw.Conn) {
		t.Helper()
		if e = c.WriteJSON(map[string]any{"type": "party_action", "payload": map[string]any{"round_id": x.RoundID, "action": map[string]any{"kind": "claim", "choice": strconv.Itoa(index)}}}); e != nil {
			t.Fatal(e)
		}
	}
	send(a)
	got := waitWire(t, b, "party_state", func(raw json.RawMessage) bool {
		var s wireState
		json.Unmarshal(raw, &s)
		return len(s.State.Locked) == 1
	})
	var privateView wireState
	json.Unmarshal(got, &privateView)
	if _, leaked := privateView.State.Data["own_cluster"]; leaked {
		t.Fatal("opponent claim was exposed")
	}
	send(b)
	reveal := func(raw json.RawMessage) bool {
		var s wireState
		json.Unmarshal(raw, &s)
		return s.State.Phase == "reveal"
	}
	var r1, r2 wireState
	json.Unmarshal(waitWire(t, a, "party_state", reveal), &r1)
	json.Unmarshal(waitWire(t, b, "party_state", reveal), &r2)
	if r1.State.Scores["TesterA"] <= 0 || r1.State.Scores["TesterA"] != r1.State.Scores["TesterB"] || r2.State.Scores["TesterA"] != r1.State.Scores["TesterA"] {
		t.Fatal("collision scoring or synchronization failed")
	}
}

// Regression for the reported 4/5 result showing two missed questions.
// Start at the last question with three correct out of four resolved rounds.
// Multiple wrong guesses, then a correct answer, must yield exactly 4/5.
func TestClassicResultsOverRealWebSocket(t *testing.T) {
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
	code := "COUNT" + uuid.NewString()[:8]
	conn, _ := dialFixture(t, listener.Addr().String(), code, "CountTester", "FLAG")
	waitWire(t, conn, "room_joined", nil)
	r := GlobalHub.GetRoom(code)
	if r == nil {
		t.Fatal("room missing")
	}
	defer func() { conn.Close(); r.cancel(); GlobalHub.RemoveRoom(code) }()
	r.mu.Lock()
	r.GameState.RoomType = "SINGLE"
	r.GameState.GameMode = "FLAG"
	r.GameState.Status = domain.RoomInProgress
	r.GameState.CurrentRound = 5
	r.GameState.TotalRounds = 5
	r.GameState.CompletedRounds = 4
	r.GameState.CorrectRounds = map[string]int{"CountTester": 3}
	r.GameState.Scores = map[string]int{"CountTester": 300}
	r.GameState.Answered = map[string]bool{}
	r.GameState.RoundActive = true
	r.GameState.RoundTimeLimit = 15
	r.GameState.TimeRemaining = 10
	r.GameState.Question = &game.Question{Type: "flag", CountryName: "France", CountryCode: "FR"}
	r.roundEpoch = 5
	r.mu.Unlock()
	answer := func(value string) {
		t.Helper()
		if err := conn.WriteJSON(map[string]any{"type": "submit_answer", "payload": map[string]any{"answer": value, "round_id": 5}}); err != nil {
			t.Fatal(err)
		}
	}
	answer("Brazil")
	waitWire(t, conn, "answer_submitted", nil)
	answer("Japan")
	waitWire(t, conn, "answer_submitted", nil)
	answer("France")
	waitWire(t, conn, "answer_submitted", nil)
	var result struct {
		Completed int            `json:"completed_rounds"`
		Correct   map[string]int `json:"correct_rounds"`
	}
	if err := json.Unmarshal(waitWire(t, conn, "game_completed", nil), &result); err != nil {
		t.Fatal(err)
	}
	if result.Completed != 5 || result.Correct["CountTester"] != 4 {
		t.Fatalf("bad results: %+v", result)
	}
}
