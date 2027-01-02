package ws

import (
	"briworld/internal/utils"
	"encoding/json"
	gw "github.com/fasthttp/websocket"
	"github.com/gofiber/fiber/v2"
	fw "github.com/gofiber/websocket/v2"
	"github.com/google/uuid"
	"net"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func ticketFixture() (socketScope, socketIdentity, time.Time) {
	now := time.Unix(1000, 0)
	return socketScope{Room: "ABC234", Username: "alice", Session: "sess", Mode: "SNAPSHOT_SWITCH", RoomType: "PRIVATE"}, socketIdentity{Principal: "guest:fixture", Username: "alice", Expires: now.Add(time.Hour)}, now
}
func TestTicketSingleUseBoundAndExpired(t *testing.T) {
	scope, id, now := ticketFixture()
	s := socketTicketStore{items: map[[32]byte]socketTicketEntry{}, limit: 10}
	x, err := s.issue(scope, id, now)
	if err != nil {
		t.Fatal(err)
	}
	wrong := scope
	wrong.Room = "DIFFERENT"
	if _, err = s.consume(x, wrong, now); err == nil {
		t.Fatal("ticket worked in different room")
	}
	if v, err := s.consume(x, scope, now); err != nil || v.Principal != id.Principal {
		t.Fatal("valid ticket rejected")
	}
	if _, err = s.consume(x, scope, now); err == nil {
		t.Fatal("ticket replay accepted")
	}
	x, _ = s.issue(scope, id, now)
	if _, err = s.consume(x, scope, now.Add(31*time.Second)); err == nil {
		t.Fatal("expired ticket accepted")
	}
}
func TestTicketConcurrentConsumeAndBoundedPending(t *testing.T) {
	scope, id, now := ticketFixture()
	s := socketTicketStore{items: map[[32]byte]socketTicketEntry{}, limit: 2}
	x, _ := s.issue(scope, id, now)
	var wg sync.WaitGroup
	var successes atomic.Int32
	for range 20 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if _, err := s.consume(x, scope, now); err == nil {
				successes.Add(1)
			}
		}()
	}
	wg.Wait()
	if successes.Load() != 1 {
		t.Fatalf("expected 1 winner, got %d", successes.Load())
	}
	for i := 0; i < 2; i++ {
		scope.Session = uuid.NewString()
		if _, err := s.issue(scope, id, now); err != nil {
			t.Fatal(err)
		}
	}
	scope.Session = "overflow"
	if _, err := s.issue(scope, id, now); err == nil {
		t.Fatal("unbounded pending tickets")
	}
	if _, err := s.issue(scope, id, now.Add(31*time.Second)); err != nil {
		t.Fatal("expired tickets did not free capacity")
	}
}
func TestTicketRealHTTPWebSocketHandshake(t *testing.T) {
	secret := "local-fixture-secret-for-websocket-tests-only"
	t.Setenv("JWT_SECRET", secret)
	app := fiber.New(fiber.Config{DisableStartupMessage: true})
	app.Post("/ticket", IssueSocketTicket)
	app.Use("/ws", UpgradeWebSocket)
	app.Get("/ws", fw.New(HandleWebSocket))
	l, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Skip(err)
	}
	go app.Listener(l)
	defer app.Shutdown()
	code := "TEST" + uuid.NewString()[:8]
	GlobalHub.ReserveRoom(code, "SNAPSHOT_SWITCH", "PRIVATE")
	defer func() {
		if r := GlobalHub.GetRoom(code); r != nil {
			r.cancel()
			GlobalHub.RemoveRoom(code)
		}
	}()
	name := "TicketGuest"
	session := uuid.NewString()
	token, err := utils.GenerateJWT(uuid.NewString(), name, "", guestKey(secret), 3600)
	if err != nil {
		t.Fatal(err)
	}
	body, _ := json.Marshal(map[string]any{"room": code, "username": name, "session": session, "mode": "SNAPSHOT_SWITCH", "room_type": "PRIVATE", "guest_token": token})
	resp, err := http.Post("http://"+l.Addr().String()+"/ticket", "application/json", strings.NewReader(string(body)))
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		t.Fatalf("ticket endpoint: %d", resp.StatusCode)
	}
	if resp.Header.Get("Cache-Control") != "no-store" {
		t.Fatal("ticket cache policy")
	}
	var result struct {
		Ticket string `json:"ticket"`
	}
	if json.NewDecoder(resp.Body).Decode(&result) != nil || result.Ticket == "" {
		t.Fatal("missing ticket")
	}
	q := url.Values{"room": {code}, "username": {name}, "session": {session}, "mode": {"SNAPSHOT_SWITCH"}, "type": {"PRIVATE"}, "ticket": {result.Ticket}}
	dial := func() *gw.Conn {
		c, _, e := gw.DefaultDialer.Dial("ws://"+l.Addr().String()+"/ws?"+q.Encode(), http.Header{"Origin": {"http://localhost:5173"}})
		if e != nil {
			t.Fatal(e)
		}
		return c
	}
	c := dial()
	defer c.Close()
	waitWire(t, c, "room_joined", nil)
	retry := dial()
	defer retry.Close()
	waitWire(t, retry, "session_invalid", nil)
}

func TestTicketOverlappingNavigation(t *testing.T) {
	scope, id, now := ticketFixture()
	s := socketTicketStore{items: map[[32]byte]socketTicketEntry{}, limit: 20}
	first, e := s.issue(scope, id, now)
	if e != nil {
		t.Fatal(e)
	}
	second, e := s.issue(scope, id, now)
	if e != nil {
		t.Fatal(e)
	}
	if _, e = s.consume(first, scope, now); e != nil {
		t.Fatal("second issue invalidated first handshake", e)
	}
	if _, e = s.consume(second, scope, now); e != nil {
		t.Fatal(e)
	}
	for i := 0; i < 8; i++ {
		if _, e = s.issue(scope, id, now); e != nil {
			t.Fatal(e)
		}
	}
	if _, e = s.issue(scope, id, now); e == nil {
		t.Fatal("unbounded tickets per principal")
	}
}
