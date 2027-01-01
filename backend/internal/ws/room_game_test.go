package ws

import (
	"briworld/internal/domain"
	"briworld/internal/game"
	"testing"
	"time"
)

func TestStartGame(t *testing.T) {
	room := NewRoom("TEST123")
	defer room.cancel()

	room.Owner = "alice"
	room.GameState.Status = domain.RoomWaiting
	room.GameState.GameMode = "FLAG"
	room.GameState.RoomType = "SINGLE"
	fixtureMember(room, "alice")

	// Start game (will fail to start round due to no countries, but status should change)
	room.StartGame("alice")

	// Wait briefly for async operations
	time.Sleep(50 * time.Millisecond)

	// Verify status changed to in_progress or completed (if round failed)
	room.mu.RLock()
	status := room.GameState.Status
	room.mu.RUnlock()

	if status == domain.RoomWaiting {
		t.Error("Status should have changed from waiting")
	}
}

func TestStartGameNonOwner(t *testing.T) {
	room := NewRoom("TEST123")
	defer room.cancel()

	room.Owner = "alice"
	room.GameState.Status = domain.RoomWaiting

	room.StartGame("bob")

	// Status should not change
	room.mu.RLock()
	status := room.GameState.Status
	room.mu.RUnlock()

	if status != domain.RoomWaiting {
		t.Errorf("Non-owner changed game status to %v", status)
	}
}

func TestStartGameAlreadyStarted(t *testing.T) {
	room := NewRoom("TEST123")
	defer room.cancel()

	room.Owner = "alice"
	room.GameState.Status = domain.RoomInProgress
	room.GameState.CurrentRound = 5

	room.StartGame("alice")

	// Round should not reset
	room.mu.RLock()
	round := room.GameState.CurrentRound
	room.mu.RUnlock()

	if round != 5 {
		t.Errorf("Round changed to %d when game already started", round)
	}
}

func TestEndRound(t *testing.T) {
	room := NewRoom("TEST123")
	defer room.cancel()

	room.GameState.RoundActive = true
	room.GameState.CurrentRound = 1

	room.EndRound()

	// Verify round ended
	room.mu.RLock()
	active := room.GameState.RoundActive
	room.mu.RUnlock()

	if active {
		t.Error("Round still active after EndRound")
	}
}

func TestEndRoundNotActive(t *testing.T) {
	room := NewRoom("TEST123")
	defer room.cancel()

	room.GameState.RoundActive = false
	room.GameState.CurrentRound = 1

	room.EndRound()

	// Should handle gracefully
	room.mu.RLock()
	round := room.GameState.CurrentRound
	room.mu.RUnlock()

	if round != 1 {
		t.Error("Round changed when not active")
	}
}

func TestEndRoundFlagSingleAdvancesOnCorrectAnswer(t *testing.T) {
	room := NewRoom("TEST123")
	defer room.cancel()

	room.GameState.Status = domain.RoomInProgress
	room.GameState.GameMode = "FLAG"
	room.GameState.RoomType = "SINGLE"
	room.GameState.RoundActive = true
	room.GameState.CurrentRound = 1
	room.GameState.TotalRounds = 3
	room.GameState.Question = &game.Question{
		Type:        "flag",
		CountryName: "France",
		CountryCode: "FR",
	}
	room.GameState.Scores["alice"] = 100
	room.GameState.Answered["alice"] = true

	go room.EndRound()
	time.Sleep(100 * time.Millisecond)

	room.mu.RLock()
	status := room.GameState.Status
	roundActive := room.GameState.RoundActive
	room.mu.RUnlock()

	if status != domain.RoomInProgress {
		t.Fatalf("status = %v, want %v", status, domain.RoomInProgress)
	}
	if roundActive {
		t.Fatal("expected the round to end before advancing")
	}
}

func TestFinalRoundEndsGameEvenWithoutCorrectAnswer(t *testing.T) {
	room := NewRoom("TEST123")
	defer room.cancel()
	room.GameState.Status = domain.RoomInProgress
	room.GameState.GameMode = "FLAG"
	room.GameState.RoomType = "SINGLE"
	room.GameState.RoundActive = true
	room.GameState.CurrentRound = 3
	room.GameState.TotalRounds = 3
	room.GameState.Question = &game.Question{Type: "flag", CountryName: "France", CountryCode: "FR"}
	room.GameState.Scores["alice"] = 0
	go room.EndRound()
	time.Sleep(1200 * time.Millisecond)
	room.mu.RLock()
	defer room.mu.RUnlock()
	if room.GameState.Status != domain.RoomCompleted {
		t.Fatalf("status = %v", room.GameState.Status)
	}
}
func TestRestartGame(t *testing.T) {
	room := NewRoom("TEST123")
	defer room.cancel()

	room.Owner = "alice"
	room.GameState.Scores["alice"] = 100
	room.GameState.Scores["bob"] = 75
	room.GameState.CurrentRound = 10
	room.GameState.RoomType = "PRIVATE"

	room.RestartGame("alice")

	// Wait for restart to process
	time.Sleep(50 * time.Millisecond)

	// Verify scores reset
	room.mu.RLock()
	aliceScore := room.GameState.Scores["alice"]
	bobScore := room.GameState.Scores["bob"]
	round := room.GameState.CurrentRound
	room.mu.RUnlock()

	if aliceScore != 0 {
		t.Errorf("alice score = %d, want 0", aliceScore)
	}
	if bobScore != 0 {
		t.Errorf("bob score = %d, want 0", bobScore)
	}
	if round != 0 {
		t.Errorf("CurrentRound = %d, want 0", round)
	}
}

func TestRestartGameNonOwner(t *testing.T) {
	room := NewRoom("TEST123")
	defer room.cancel()

	room.Owner = "alice"
	room.GameState.Scores["alice"] = 100
	room.GameState.CurrentRound = 10

	room.RestartGame("bob")

	// Scores should not reset
	room.mu.RLock()
	score := room.GameState.Scores["alice"]
	round := room.GameState.CurrentRound
	room.mu.RUnlock()

	if score != 100 {
		t.Error("Non-owner was able to restart game")
	}
	if round != 10 {
		t.Error("Non-owner changed game state")
	}
}

func TestCloseRoom(t *testing.T) {
	room := NewRoom("TEST123")

	room.Owner = "alice"
	room.GameState.Status = domain.RoomInProgress

	// Add client
	client := &Client{
		Username: "alice",
		Send:     make(chan []byte, 10),
	}
	room.mu.Lock()
	room.Clients[client] = true
	room.mu.Unlock()

	room.CloseRoom("alice")

	// Wait for close to process
	time.Sleep(150 * time.Millisecond)

	// Verify room closed
	room.mu.RLock()
	status := room.GameState.Status
	cleanedUp := room.isCleanedUp
	clientCount := len(room.Clients)
	room.mu.RUnlock()

	if status != domain.RoomClosed {
		t.Errorf("Status = %v, want %v", status, domain.RoomClosed)
	}
	if !cleanedUp {
		t.Error("Room not marked as cleaned up")
	}
	if clientCount != 0 {
		t.Errorf("Clients not removed, count = %d", clientCount)
	}
}

func TestCloseRoomNonOwner(t *testing.T) {
	room := NewRoom("TEST123")
	defer room.cancel()

	room.Owner = "alice"
	room.GameState.Status = domain.RoomInProgress

	room.CloseRoom("bob")

	// Status should not change
	room.mu.RLock()
	status := room.GameState.Status
	room.mu.RUnlock()

	if status != domain.RoomInProgress {
		t.Error("Non-owner was able to close room")
	}
}

func TestAutoCleanup(t *testing.T) {
	room := NewRoom("TEST123")

	room.GameState.Status = domain.RoomInProgress

	room.AutoCleanup()

	// Wait for cleanup
	time.Sleep(50 * time.Millisecond)

	// Verify cleanup
	room.mu.RLock()
	status := room.GameState.Status
	cleanedUp := room.isCleanedUp
	room.mu.RUnlock()

	if status != domain.RoomClosed {
		t.Errorf("Status = %v, want %v", status, domain.RoomClosed)
	}
	if !cleanedUp {
		t.Error("Room not marked as cleaned up")
	}
}

func TestAutoCleanupWithPlayers(t *testing.T) {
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

	room.AutoCleanup()

	// Wait
	time.Sleep(50 * time.Millisecond)

	// Should not cleanup with players
	room.mu.RLock()
	cleanedUp := room.isCleanedUp
	room.mu.RUnlock()

	if cleanedUp {
		t.Error("Room cleaned up despite having players")
	}
}

func TestQuizRoundResultsAreAuthoritativeAndIdempotent(t *testing.T) {
	r := NewRoom("RESULTS")
	defer r.cancel()
	g := r.GameState
	g.GameMode = "FLAG"
	g.TotalRounds = 5
	g.Scores["alice"] = 0
	g.Scores["bob"] = 0
	g.Question = &game.Question{CountryName: "France", CountryCode: "FR"}
	for n := 1; n <= 5; n++ {
		r.mu.Lock()
		g.CurrentRound = n
		g.RoundActive = true
		g.Answered = map[string]bool{"alice": n != 5, "bob": n <= 2}
		r.recordQuizRoundLocked()
		// A retransmission or double round end cannot award an additional result.
		r.recordQuizRoundLocked()
		r.mu.Unlock()
	}
	payload := r.BuildStatePayload()
	if payload["completed_rounds"] != 5 {
		t.Fatalf("completed_rounds=%v", payload["completed_rounds"])
	}
	scores := payload["correct_rounds"].(map[string]int)
	if scores["alice"] != 4 || scores["bob"] != 2 {
		t.Fatalf("incorrect tally: %#v", scores)
	}
	scores["alice"] = 100
	if g.CorrectRounds["alice"] != 4 {
		t.Fatal("snapshot mutated authoritative state")
	}
}
func TestQuizResultIgnoresUnresolvedAndNonQuizRound(t *testing.T) {
	r := NewRoom("UNRESOLVED")
	defer r.cancel()
	g := r.GameState
	g.GameMode = "FLAG"
	g.CurrentRound = 1
	g.TotalRounds = 5
	r.recordQuizRoundLocked()
	if g.CompletedRounds != 0 {
		t.Fatal("unresolved question counted")
	}
	g.Question = &game.Question{CountryName: "France", CountryCode: "FR"}
	g.GameMode = "WORLD_MAP"
	r.recordQuizRoundLocked()
	if g.CompletedRounds != 0 {
		t.Fatal("map counted as quiz")
	}
	g.GameMode = "SIGNAL_GARDEN"
	r.recordQuizRoundLocked()
	if g.CompletedRounds != 0 {
		t.Fatal("party round counted as quiz")
	}
}

func TestSnapshotVersionIncreasesAndCopiesResults(t *testing.T) {
	r := NewRoom("snapshot-version")
	defer r.cancel()
	first := r.BuildStatePayload()
	r.mu.Lock()
	r.GameState.CompletedRounds = 5
	r.GameState.CorrectRounds["Alice"] = 4
	r.mu.Unlock()
	second := r.BuildStatePayload()
	if first["snapshot_version"].(uint64) >= second["snapshot_version"].(uint64) {
		t.Fatal("snapshot not monotonic")
	}
	if first["completed_rounds"].(int) != 0 || second["completed_rounds"].(int) != 5 || second["correct_rounds"].(map[string]int)["Alice"] != 4 {
		t.Fatal("snapshot results changed or missing")
	}
}
