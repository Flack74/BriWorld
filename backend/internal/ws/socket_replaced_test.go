package ws

import (
	gw "github.com/fasthttp/websocket"
	"github.com/gofiber/fiber/v2"
	fw "github.com/gofiber/websocket/v2"
	"github.com/google/uuid"
	"net"
	"net/http"
	"net/url"
	"testing"
	"time"
)

func TestReplacedSocketReceivesTerminalClose(t *testing.T) {
	t.Setenv("JWT_SECRET", "local-fixture-secret-for-websocket-tests-only")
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
	addr := listener.Addr().String()
	old, token := dialFixture(t, addr, code, "Host", "SNAPSHOT_SWITCH")
	waitWire(t, old, "room_joined", nil)
	defer func() {
		if r := GlobalHub.GetRoom(code); r != nil {
			r.cancel()
			GlobalHub.RemoveRoom(code)
		}
	}()
	q := url.Values{"room": {code}, "username": {"Host"}, "session": {uuid.NewString()}, "mode": {"SNAPSHOT_SWITCH"}, "type": {"PRIVATE"}, "guest_token": {token}, "join_existing": {"true"}}
	fresh, _, err := gw.DefaultDialer.Dial("ws://"+addr+"/ws?"+q.Encode(), http.Header{"Origin": {"http://localhost:5173"}})
	if err != nil {
		t.Fatal(err)
	}
	defer fresh.Close()
	waitWire(t, fresh, "room_joined", nil)
	_ = old.SetReadDeadline(time.Now().Add(2 * time.Second))
	for {
		_, _, err = old.ReadMessage()
		if err != nil {
			break
		}
	}
	if !gw.IsCloseError(err, 4001) {
		t.Fatalf("old tab didn't receive terminal replacement close: %v", err)
	}
}
