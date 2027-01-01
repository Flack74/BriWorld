package ws

import (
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
func dialFixture(t *testing.T, addr, room, username string) (*gw.Conn, string) {
	t.Helper()
	secret := "local-fixture-secret-for-websocket-tests-only"
	token, e := utils.GenerateJWT(uuid.NewString(), username, "", guestKey(secret), 3600)
	if e != nil {
		t.Fatal(e)
	}
	params := url.Values{"room": {room}, "username": {username}, "session": {uuid.NewString()}, "mode": {"SIGNAL_GARDEN"}, "type": {"PRIVATE"}, "guest_token": {token}}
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
