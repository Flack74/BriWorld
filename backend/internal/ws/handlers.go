package ws

import (
	"encoding/json"
	"fmt"
	"log"
	"strconv"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/websocket/v2"
	"github.com/google/uuid"
)

var GlobalHub = NewHub()

func init() {
	go GlobalHub.Run()
}

func HandleWebSocket(c *websocket.Conn) {
	roomCode := c.Query("room")
	username := c.Query("username")
	sessionID := c.Query("session")
	gameMode := c.Query("mode")
	roomType := c.Query("type")
	rounds := c.Query("rounds")
	timeout := c.Query("timeout")
	token := c.Query("token")

	if !validRoomCode.MatchString(roomCode) || !validName(username) {
		log.Println("Missing room or username")
		c.Close()
		return
	}

	if sessionID == "" || len(sessionID) > 128 {
		log.Println("Missing session ID")
		c.Close()
		return
	}

	if gameMode == "" {
		gameMode = "FLAG"
	}
	if roomType == "" {
		roomType = "SINGLE"
	}

	if !IsSupportedMode(gameMode, roomType) {
		rejectSocket(c, "unsupported_game_mode", "Invalid game mode or room type")
		return
	}
	joinExisting := c.Query("join_existing") == "true"
	watchOnly := c.Query("watch") == "true"
	scope := socketScope{Room: roomCode, Username: username, Session: sessionID, Mode: gameMode, RoomType: roomType, JoinExisting: joinExisting, WatchOnly: watchOnly}
	var identity socketIdentity
	var err error
	if ticket := c.Query("ticket"); ticket != "" {
		identity, err = liveSocketTickets.consume(ticket, scope, time.Now())
	} else {
		identity, err = resolveIdentity(token, c.Query("guest_token"), username)
	}
	if err != nil {
		rejectSocket(c, "session_invalid", "Your session is invalid or expired. Sign in or return to the lobby.")
		return
	}
	isAuthenticated := identity.UserID != ""

	if strings.HasPrefix(roomCode, "PUBLIC_") && (roomType != "PUBLIC" || !strings.HasPrefix(roomCode, "PUBLIC_"+gameMode+"_") && roomCode != "PUBLIC_"+gameMode) {
		rejectSocket(c, "room_type_mismatch", "Invalid public room")
		return
	}

	roundsCount := 10
	if rounds != "" {
		if r, err := strconv.Atoi(rounds); err == nil && r > 0 {
			if !isAuthenticated && r > 20 {
				roundsCount = 20
			} else if r <= 100 {
				roundsCount = r
			}
		}
	}

	timeoutSeconds := 15
	if timeout != "" {
		if t, err := strconv.Atoi(timeout); err == nil && t >= 10 && t <= 60 {
			timeoutSeconds = t
		}
	}

	// Check if room exists (O(1) lookup)
	existingRoom := GlobalHub.GetRoom(roomCode)
	if (joinExisting || watchOnly) && existingRoom == nil {
		rejectSocket(c, "room_expired", "Room not found or expired. Check the room code.")
		return
	}
	if watchOnly && roomType != "PUBLIC" {
		rejectSocket(c, "room_type_mismatch", "Watch is for live public matches")
		return
	}

	log.Printf("[DEBUG] Room lookup: code=%s, exists=%v, requestedMode=%s", roomCode, existingRoom != nil, gameMode)

	// Validate game mode if room already exists
	if existingRoom != nil {
		existingRoom.mu.RLock()
		existingMode := existingRoom.GameState.GameMode
		existingType := existingRoom.GameState.RoomType
		isCompleted := existingRoom.GameState.Status == "completed"
		isEmpty := len(existingRoom.Clients) == 0
		existingRoom.mu.RUnlock()

		log.Printf("[DEBUG] Existing room: mode=%s, completed=%v, empty=%v", existingMode, isCompleted, isEmpty)

		// Only validate mode if room is active (not completed or has players)
		if existingType != "" && existingType != roomType && !(isCompleted && isEmpty) {
			rejectSocket(c, "room_type_mismatch", "Room type does not match")
			return
		}
		if existingMode != "" && existingMode != gameMode && !(isCompleted && isEmpty) {
			log.Printf("Game mode mismatch: room %s is %s but user tried to join with %s", roomCode, existingMode, gameMode)
			msg := map[string]any{
				"type": "game_mode_mismatch",
				"payload": map[string]any{
					"message":   fmt.Sprintf("Room %s is for %s mode, but you selected %s mode. Please go back and select %s mode.", roomCode, existingMode, gameMode, existingMode),
					"room_mode": existingMode,
					"your_mode": gameMode,
					"room_code": roomCode,
				},
			}
			if data, err := json.Marshal(msg); err == nil {
				c.SetWriteDeadline(time.Now().Add(10 * time.Second))
				c.WriteMessage(websocket.TextMessage, data)
			}
			time.Sleep(100 * time.Millisecond)
			c.Close()
			return
		}
	}

	room := GlobalHub.AdmitRoom(roomCode, gameMode, roomType, joinExisting || watchOnly)

	if room == nil {
		log.Printf("Room %s is closed/expired, rejecting connection", roomCode)
		msg := map[string]any{
			"type": "room_expired",
			"payload": map[string]any{
				"message": "This room has expired due to inactivity",
			},
		}
		if data, err := json.Marshal(msg); err == nil {
			c.SetWriteDeadline(time.Now().Add(10 * time.Second))
			c.WriteMessage(websocket.TextMessage, data)
		}
		time.Sleep(100 * time.Millisecond)
		c.Close()
		return
	}

	// Reconnection uses the live room and verified principal; never restore client-supplied snapshots.

	room.mu.Lock()
	if room.GameState.GameMode == "" {
		room.GameState.GameMode = gameMode
	} else if room.GameState.GameMode != gameMode {
		// Double-check: game mode was set by another user after our first check
		existingMode := room.GameState.GameMode
		room.mu.Unlock()
		log.Printf("Game mode mismatch (race condition): room is %s but user tried to join with %s", existingMode, gameMode)
		msg := map[string]any{
			"type": "game_mode_mismatch",
			"payload": map[string]any{
				"message":   fmt.Sprintf("This room is for %s mode, but you selected %s mode", existingMode, gameMode),
				"room_mode": existingMode,
				"your_mode": gameMode,
			},
		}
		if data, err := json.Marshal(msg); err == nil {
			c.SetWriteDeadline(time.Now().Add(10 * time.Second))
			c.WriteMessage(websocket.TextMessage, data)
		}
		time.Sleep(100 * time.Millisecond)
		c.Close()
		return
	}
	if room.GameState.RoomType == "" {
		room.GameState.RoomType = roomType
	} else if room.GameState.RoomType != roomType {
		room.mu.Unlock()
		rejectSocket(c, "room_type_mismatch", "Room type does not match")
		return
	}
	room.mu.Unlock()

	client := &Client{
		ID:        uuid.New().String(),
		Username:  username,
		SessionID: sessionID,
		Principal: identity.Principal, UserID: identity.UserID, ExpiresAt: identity.Expires,
		RoomID:         roomCode,
		Conn:           c.Conn, // retain the underlying socket, never Fiber’s pooled wrapper
		Send:           make(chan []byte, 96),
		admission:      make(chan bool, 1),
		RoundsCount:    roundsCount,
		GameMode:       gameMode,
		RoomType:       roomType,
		IsGuest:        !isAuthenticated,
		WatchOnly:      watchOnly,
		AvatarURL:      identity.Avatar,
		BannerURL:      identity.Banner,
		TimeoutSeconds: timeoutSeconds,
	}

	// Set room reference immediately to avoid race condition
	client.Room = room

	// Start WritePump BEFORE registering to ensure it's ready to receive messages
	writerDone := make(chan struct{})
	go func() { defer close(writerDone); client.WritePump() }()
	defer func() { client.closeSend(); <-writerDone }()

	// Register the client with timeout to prevent blocking
	select {
	case room.Register <- client:
		// Await admission by the room loop before processing any incoming actions.
	case <-room.ctx.Done():
		client.closeSend()
		return
	case <-time.After(5 * time.Second):
		log.Printf("Registration timeout for %s in room %s", username, roomCode)
		client.closeSend()
		c.Close()
		return
	}

	select {
	case accepted := <-client.admission:
		if !accepted {
			return
		}
	case <-room.ctx.Done():
		client.closeSend()
		return
	}

	// ReadPump blocks until connection closes
	client.ReadPump()
}

func UpgradeWebSocket(c *fiber.Ctx) error {
	if websocket.IsWebSocketUpgrade(c) {
		return c.Next()
	}
	return fiber.ErrUpgradeRequired
}

func rejectSocket(c *websocket.Conn, kind, message string) {
	data, _ := json.Marshal(Message{Type: kind, Payload: map[string]string{"message": message}})
	c.SetWriteDeadline(time.Now().Add(2 * time.Second))
	c.WriteMessage(websocket.TextMessage, data)
	c.Close()
}
