package ws

import (
	"briworld/internal/domain"
	"briworld/internal/game"
	"encoding/json"
	"testing"
	"time"
)

func TestRegistrationAdmissionBeforeSocketActions(t *testing.T) {
	r := NewRoom("ADMISSION")
	defer r.cancel()
	go r.Run()
	c := &Client{Username: "alice", Principal: "guest:alice", Send: make(chan []byte, 32), admission: make(chan bool, 1), GameMode: "WORLD_MAP", RoomType: "PRIVATE", RoundsCount: 5}
	r.Register <- c
	select {
	case accepted := <-c.admission:
		if !accepted {
			t.Fatal("valid player rejected")
		}
	case <-time.After(time.Second):
		t.Fatal("no admission acknowledgement")
	}
	r.mu.RLock()
	active := r.Clients[c]
	r.mu.RUnlock()
	if !active {
		t.Fatal("acknowledged before admission")
	}
	r.HandleMessage(c, &Message{Type: "set_color", Payload: map[string]string{"color": "#abcdef"}})
	r.mu.RLock()
	defer r.mu.RUnlock()
	if r.GameState.PlayerColors[c.Username] != "#abcdef" {
		t.Fatal("first action was dropped after admission")
	}
}

func TestClosedRoomRejectsAdmission(t *testing.T) {
	r := NewRoom("CLOSED")
	defer r.cancel()
	r.GameState.Status = domain.RoomClosed
	c := &Client{Username: "alice", Send: make(chan []byte, 5), GameMode: "FLAG", RoomType: "PRIVATE"}
	if r.AddClient(c) {
		t.Fatal("closed room admitted player")
	}
	if len(r.Clients) != 0 || len(r.memberships) != 0 {
		t.Fatal("closed room altered")
	}
	data := <-c.Send
	var message Message
	if err := json.Unmarshal(data, &message); err != nil || message.Type != "room_expired" {
		t.Fatalf("unexpected rejection: %s", data)
	}
}

func TestSingleRoomCannotAcquireAnotherPlayer(t *testing.T) {
	r := NewRoom("SOLO")
	defer r.cancel()
	r.GameState.RoomType = "SINGLE"
	r.GameState.Status = domain.RoomCompleted
	r.Owner = "alice"
	owner := fixtureMember(r, "alice")
	other := &Client{Username: "bob", Principal: "guest:bob", Send: make(chan []byte, 10), RoomType: "SINGLE"}
	if r.AddClient(other) {
		t.Fatal("other user admitted into solo room")
	}
	r.GameState.Status = domain.RoomWaiting
	r.ToggleSpectator(owner)
	if owner.IsSpectator {
		t.Fatal("solo player could abandon player role")
	}
}

func TestPermanentLeaveRejectsFurtherActions(t *testing.T) {
	r := NewRoom("LEAVE")
	defer r.cancel()
	c := fixtureMember(r, "alice")
	r.Owner = "alice"
	r.HandleMessage(c, &Message{Type: "leave_room"})
	r.HandleMessage(c, &Message{Type: "set_color", Payload: map[string]string{"color": "#123456"}})
	if _, ok := r.GameState.PlayerColors[c.Username]; ok {
		t.Fatal("left player can still mutate room")
	}
}

func TestRoomSnapshotIndependentOfLiveState(t *testing.T) {
	r := NewRoom("SNAPSHOT")
	defer r.cancel()
	r.GameState.CompletedRounds = 2
	r.GameState.CorrectRounds["alice"] = 1
	r.GameState.UsedCountries["FR"] = true
	r.GameState.Question = &game.Question{CountryCode: "FR", Neighbors: []string{"Spain"}, Hints: &game.QuestionHints{Region: "Europe"}}
	r.GameState.MessageReactions["1"] = map[string][]string{"x": {"alice"}}
	store := &RoomStateManager{states: map[string]*RoomStateSnapshot{}, ttl: time.Minute}
	store.SaveRoomState(r)
	r.GameState.CorrectRounds["alice"] = 2
	r.GameState.UsedCountries["FR"] = false
	r.GameState.Question.Neighbors[0] = "Belgium"
	r.GameState.Question.Hints.Region = "Other"
	r.GameState.MessageReactions["1"]["x"][0] = "bob"
	snapshot := store.GetRoomState(r.ID)
	if snapshot.GameState.CompletedRounds != 2 || snapshot.GameState.CorrectRounds["alice"] != 1 || !snapshot.GameState.UsedCountries["FR"] || snapshot.GameState.Question.Neighbors[0] != "Spain" || snapshot.GameState.Question.Hints.Region != "Europe" || snapshot.GameState.MessageReactions["1"]["x"][0] != "alice" {
		t.Fatal("saved state shared mutable live data")
	}
	r.RestoreFromSnapshot(snapshot)
	r.GameState.CorrectRounds["alice"] = 3
	if snapshot.GameState.CorrectRounds["alice"] != 1 || store.GetRoomState(r.ID).GameState.CorrectRounds["alice"] != 1 {
		t.Fatal("restored state shared saved map")
	}
}

func TestSpectatorPromotionRestoresPlayableOwner(t *testing.T) {
	r := NewRoom("PROMOTED")
	defer r.cancel()
	r.GameState.RoomType = "PRIVATE"
	a := fixtureMember(r, "alice")
	b := fixtureMember(r, "bob")
	a.IsSpectator, b.IsSpectator = true, true
	r.Owner = a.Username
	r.AcceptPromotion(b)
	if r.Owner != b.Username || b.IsSpectator {
		t.Fatal("promoted player cannot start next game")
	}
	r.ToggleSpectator(b)
	if b.IsSpectator {
		t.Fatal("last player could leave lobby with spectator-only owner")
	}
}

func TestLeavingMatchCannotEraseScoreOrMapClaims(t *testing.T) {
	for _, status := range []domain.RoomStatus{domain.RoomInProgress, domain.RoomCompleted} {
		t.Run(string(status), func(t *testing.T) {
			r := NewRoom("RESULT")
			defer r.cancel()
			r.GameState.RoomType = "PRIVATE"
			r.GameState.GameMode = "WORLD_MAP"
			r.GameState.Status = status
			a, b := fixtureMember(r, "alice"), fixtureMember(r, "bob")
			r.Owner = b.Username
			r.GameState.Scores[a.Username] = 20
			r.GameState.Scores[b.Username] = 10
			r.GameState.PaintedCountries["IN"] = a.Username
			r.GameState.PaintedCountries["FR"] = a.Username
			r.GameState.PlayerColors[a.Username] = "#123456"
			r.GameState.Submitted[a.Username] = true
			r.authenticatedUsers[a.Username] = "alice-id"
			a.PermanentLeave = true
			r.RemoveClient(a)
			if r.GameState.Scores[a.Username] != 20 || r.GameState.PaintedCountries["IN"] != a.Username || r.GameState.PlayerColors[a.Username] != "#123456" || !r.GameState.Submitted[a.Username] || r.authenticatedUsers[a.Username] != "alice-id" {
				t.Fatal("leaving changed an admitted match result")
			}
			r.GameState.Status = domain.RoomCompleted
			r.RestartGame(b.Username)
			if _, exists := r.GameState.Scores[a.Username]; exists || len(r.GameState.PaintedCountries) != 0 || r.memberships[a.Username] != "" || r.authenticatedUsers[a.Username] != "" {
				t.Fatal("rematch carried stale participants")
			}
		})
	}
}

func TestPartyRosterSurvivesLobbyToArenaDisconnect(t *testing.T) {
	r := NewRoom("ROSTER")
	defer r.cancel()
	r.GameState.RoomType = "PRIVATE"
	r.GameState.GameMode = "SPLIT_DECISION"
	r.GameState.Status = domain.RoomInProgress
	a, b := fixtureMember(r, "alice"), fixtureMember(r, "bob")
	r.Owner = a.Username
	r.RemoveClient(b)
	r.startParty()
	if r.partyEngine == nil || r.GameState.Status != domain.RoomInProgress || !hasScore(r.GameState.Scores, b.Username) {
		t.Fatal("disconnect between start and engine creation changed the match roster")
	}
}

func TestCompletedRoomReconnectionRespectsParticipantIdentity(t *testing.T) {
	h := NewHub()
	if !h.ReserveRoom("RETURN", "FLAG", "PRIVATE") {
		t.Fatal("reservation failed")
	}
	r := h.AdmitRoom("RETURN", "FLAG", "PRIVATE", false)
	defer r.cancel()
	r.mu.Lock()
	r.GameState.Status = domain.RoomCompleted
	r.GameState.Scores["alice"] = 100
	r.memberships["alice"] = "guest:alice"
	r.Owner = "alice"
	r.mu.Unlock()
	if h.AdmitRoom("RETURN", "FLAG", "PRIVATE", true) != r {
		t.Fatal("finished match cannot recover after network drop")
	}
	if r.AddClient(&Client{Username: "bob", Principal: "guest:bob", Send: make(chan []byte, 32)}) {
		t.Fatal("stranger recovered empty completed room")
	}
	if !r.AddClient(&Client{Username: "alice", Principal: "guest:alice", Send: make(chan []byte, 32)}) {
		t.Fatal("original player cannot recover result")
	}
}

func TestFinalResultPublishedBeforeRematch(t *testing.T) {
	r := NewRoom("FINAL")
	defer r.cancel()
	a := fixtureMember(r, "alice")
	r.Owner = a.Username
	r.GameState.RoomType = "PRIVATE"
	r.GameState.Status = domain.RoomInProgress
	r.GameState.Scores[a.Username] = 100
	r.EndGame()
	r.RestartGame(a.Username)
	var msg struct {
		Type    string
		Payload struct {
			Status string
			Scores map[string]int
		}
	}
	if err := json.Unmarshal(<-r.Broadcast, &msg); err != nil || msg.Type != "game_completed" || msg.Payload.Status != "completed" || msg.Payload.Scores[a.Username] != 100 {
		t.Fatalf("final result overwritten by rematch: %+v", msg)
	}
}

func TestRenamedAccountCannotOccupyTwoSlots(t *testing.T) {
	r := NewRoom("RENAMED")
	defer r.cancel()
	r.GameState.RoomType = "PRIVATE"
	r.GameState.Status = domain.RoomInProgress
	a := fixtureMember(r, "old-name")
	a.Principal = "user:fixture"
	r.memberships[a.Username] = a.Principal
	other := &Client{Username: "new-name", Principal: a.Principal, Send: make(chan []byte, 32)}
	if r.AddClient(other) {
		t.Fatal("same account admitted with second display name")
	}
	if len(r.memberships) != 1 || len(r.GameState.Scores) != 1 {
		t.Fatal("duplicate identity mutated roster")
	}
}
