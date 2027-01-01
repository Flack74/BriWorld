package ws

import (
	"briworld/internal/domain"
	"briworld/internal/game"
	"encoding/json"
	"testing"
	"time"
)

func TestHandleAnswer(t *testing.T) {
	room := NewRoom("TEST123")
	defer room.cancel()

	// Set up game state
	room.GameState.Status = domain.RoomInProgress
	room.GameState.RoundActive = true
	room.GameState.Question = &game.Question{
		Type:        "flag",
		CountryName: "France",
		CountryCode: "FR",
	}
	room.GameState.Scores["alice"] = 0
	room.GameState.TimeRemaining = 10

	client := &Client{
		Username: "alice",
		Send:     make(chan []byte, 10),
	}

	// Test correct answer
	payload := map[string]interface{}{
		"answer": "France",
	}

	room.HandleAnswer(client, payload)

	// Verify answer was recorded
	if !room.GameState.Answered["alice"] {
		t.Error("Answer not recorded")
	}

	// Verify score increased
	if room.GameState.Scores["alice"] <= 0 {
		t.Error("Score not updated for correct answer")
	}
}

func TestHandleAnswerAlreadyAnswered(t *testing.T) {
	room := NewRoom("TEST123")
	defer room.cancel()

	room.GameState.RoundActive = true
	room.GameState.Answered["alice"] = true
	room.GameState.Scores["alice"] = 50

	client := &Client{
		Username: "alice",
		Send:     make(chan []byte, 10),
	}

	payload := map[string]interface{}{
		"answer": "France",
	}

	initialScore := room.GameState.Scores["alice"]
	room.HandleAnswer(client, payload)

	// Score should not change
	if room.GameState.Scores["alice"] != initialScore {
		t.Error("Score changed for already answered player")
	}
}

func TestHandleAnswerRoundNotActive(t *testing.T) {
	room := NewRoom("TEST123")
	defer room.cancel()

	room.GameState.RoundActive = false
	room.GameState.Scores["alice"] = 0

	client := &Client{
		Username: "alice",
		Send:     make(chan []byte, 10),
	}

	payload := map[string]interface{}{
		"answer": "France",
	}

	room.HandleAnswer(client, payload)

	// Answer should not be recorded
	if room.GameState.Answered["alice"] {
		t.Error("Answer recorded when round not active")
	}
}

func TestBroadcastMessage(t *testing.T) {
	room := NewRoom("TEST123")
	defer room.cancel()

	// Add client
	client := &Client{
		Username: "alice",
		Send:     make(chan []byte, 10),
	}
	room.mu.Lock()
	room.Clients[client] = true
	room.mu.Unlock()

	// Broadcast message
	room.BroadcastMessage("test_type", map[string]interface{}{
		"data": "test",
	})

	// Wait for broadcast
	select {
	case msg := <-room.Broadcast:
		var decoded Message
		if err := json.Unmarshal(msg, &decoded); err != nil {
			t.Fatalf("Failed to decode message: %v", err)
		}
		if decoded.Type != "test_type" {
			t.Errorf("Message type = %s, want test_type", decoded.Type)
		}
	case <-time.After(100 * time.Millisecond):
		t.Error("Message not broadcast")
	}
}

func TestBroadcastRoomUpdate(t *testing.T) {
	room := NewRoom("TEST123")
	defer room.cancel()

	room.Owner = "alice"
	room.GameState.GameMode = "FLAG_QUIZ"

	client := &Client{
		Username:  "alice",
		AvatarURL: "http://example.com/avatar.png",
		IsGuest:   false,
		Send:      make(chan []byte, 10),
	}
	room.mu.Lock()
	room.Clients[client] = true
	room.mu.Unlock()

	room.BroadcastRoomUpdate()

	// Verify message was broadcast
	select {
	case msg := <-room.Broadcast:
		var decoded Message
		if err := json.Unmarshal(msg, &decoded); err != nil {
			t.Fatalf("Failed to decode message: %v", err)
		}
		if decoded.Type != "room_update" {
			t.Errorf("Message type = %s, want room_update", decoded.Type)
		}
		payload, ok := decoded.Payload.(map[string]interface{})
		if !ok || payload["snapshot_version"].(float64) <= 0 || payload["owner"] != "alice" || payload["scores"] == nil {
			t.Fatalf("room update lacks versioned state: %+v", decoded.Payload)
		}
	case <-time.After(100 * time.Millisecond):
		t.Error("Room update not broadcast")
	}
}

func TestSendToClient(t *testing.T) {
	room := NewRoom("TEST123")
	defer room.cancel()

	client := &Client{
		Username: "alice",
		Send:     make(chan []byte, 10),
	}

	room.SendToClient(client, "test_message", map[string]interface{}{
		"data": "value",
	})

	// Verify client received message
	select {
	case msg := <-client.Send:
		var decoded Message
		if err := json.Unmarshal(msg, &decoded); err != nil {
			t.Fatalf("Failed to decode message: %v", err)
		}
		if decoded.Type != "test_message" {
			t.Errorf("Message type = %s, want test_message", decoded.Type)
		}
	case <-time.After(100 * time.Millisecond):
		t.Error("Client did not receive message")
	}
}

func BenchmarkHandleAnswer(b *testing.B) {
	room := NewRoom("TEST123")
	defer room.cancel()

	room.GameState.RoundActive = true
	room.GameState.Scores["alice"] = 0

	client := &Client{
		Username: "alice",
		Send:     make(chan []byte, 256),
	}

	// Drain send channel
	go func() {
		for range client.Send {
		}
	}()

	payload := map[string]interface{}{
		"answer": "France",
	}

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		room.GameState.Answered = make(map[string]bool)
		room.GameState.Submitted = make(map[string]bool)
		room.HandleAnswer(client, payload)
	}
}

func TestQuizSpeedBonusBounded(t *testing.T) {
	for _, tc := range []struct{ remaining, limit, want int }{{15, 15, 100}, {5, 15, 80}, {0, 15, 70}, {60, 60, 100}, {20, 60, 80}, {99, 15, 100}, {-1, 15, 70}} {
		if got := quizCorrectPoints(tc.remaining, tc.limit); got != tc.want {
			t.Fatalf("points(%d,%d)=%d want %d", tc.remaining, tc.limit, got, tc.want)
		}
	}
}

func TestClassicWrongGuessLocksRoundButOtherPlayersCanAnswer(t *testing.T) {
	r := NewRoom("quiz-lock")
	defer r.cancel()
	alice := &Client{Username: "alice", Principal: "guest:alice", Send: make(chan []byte, 20)}
	bob := &Client{Username: "bob", Principal: "guest:bob", Send: make(chan []byte, 20)}
	r.Clients[alice] = true
	r.Clients[bob] = true
	r.GameState.Scores = map[string]int{"alice": 0, "bob": 0}
	r.GameState.Status = domain.RoomInProgress
	r.GameState.RoomType = "PRIVATE"
	r.GameState.GameMode = "FLAG"
	r.GameState.RoundActive = true
	r.GameState.Question = &game.Question{CountryName: "France", CountryCode: "FR"}
	r.GameState.CurrentRound = 1
	r.GameState.TotalRounds = 1
	r.roundEpoch = 7
	r.HandleAnswer(alice, map[string]any{"answer": "Brazil", "round_id": 7})
	if !r.GameState.Submitted["alice"] || r.GameState.Answered["alice"] || r.roundEnding {
		t.Fatal("wrong guess should lock just Alice")
	}
	select {
	case raw := <-alice.Send:
		var event struct {
			Payload map[string]any `json:"payload"`
		}
		if err := json.Unmarshal(raw, &event); err != nil {
			t.Fatal(err)
		}
		if _, leaked := event.Payload["country_name"]; leaked {
			t.Fatal("wrong answer revealed the solution while opponent was deciding")
		}
	default:
		t.Fatal("wrong answer not acknowledged")
	}
	r.HandleAnswer(alice, map[string]any{"answer": "France", "round_id": 7})
	if r.GameState.Scores["alice"] != 0 || r.GameState.Answered["alice"] {
		t.Fatal("retry gained points")
	}
	if r.BuildStatePayload()["submitted"].(map[string]bool)["alice"] != true {
		t.Fatal("reconnect snapshot lost locked answer")
	}
	r.HandleAnswer(bob, map[string]any{"answer": "France", "round_id": 7})
	r.mu.RLock()
	defer r.mu.RUnlock()
	if !r.GameState.Submitted["bob"] || !r.GameState.Answered["bob"] || r.GameState.Scores["bob"] <= 0 || r.GameState.Scores["alice"] != 0 {
		t.Fatal("wrong submission prevented independent player from scoring")
	}
}

func TestWallClockDeadlineRejectsAnswerEvenIfTimerHasNotTicked(t *testing.T) {
	r := NewRoom("deadline")
	defer r.cancel()
	c := &Client{Username: "alice", Principal: "guest:alice", Send: make(chan []byte, 8)}
	r.Clients[c] = true
	r.GameState.Status = domain.RoomInProgress
	r.GameState.GameMode = "FLAG"
	r.GameState.RoundActive = true
	r.roundEpoch = 4
	r.GameState.TimeRemaining = 10
	r.GameState.Question = &game.Question{CountryName: "France", CountryCode: "FR"}
	r.roundDeadline = time.Now().Add(-time.Second)
	r.HandleAnswer(c, map[string]any{"answer": "France", "round_id": 4})
	if r.GameState.Submitted["alice"] || r.GameState.Scores["alice"] != 0 {
		t.Fatal("late answer accepted past wall-clock deadline")
	}
}
