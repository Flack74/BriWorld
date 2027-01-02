package ws

import (
	"briworld/internal/domain"
	"testing"
)

func ownerFixture(name string, spectator bool) *Client {
	return &Client{Username: name, Principal: "guest:" + name, IsSpectator: spectator, Send: make(chan []byte, 64)}
}
func TestOwnerGraceSurvivesArenaNavigation(t *testing.T) {
	r := NewRoom("OWNER-GRACE")
	defer r.cancel()
	r.GameState.RoomType = "PRIVATE"
	r.GameState.GameMode = "SKETCH_RELAY"
	a, b := ownerFixture("alice", false), ownerFixture("bob", false)
	r.AddClient(a)
	r.AddClient(b)
	r.mu.Lock()
	r.GameState.Status = domain.RoomInProgress
	r.GameState.Scores[a.Username] = 0
	r.GameState.Scores[b.Username] = 0
	r.mu.Unlock()
	r.RemoveClient(a)
	r.mu.RLock()
	oldGeneration := r.ownerTransferGeneration
	grace := r.ownerTransferTimer != nil
	owner := r.Owner
	r.mu.RUnlock()
	if !grace || owner != "alice" {
		t.Fatalf("host lost ownership during route handoff: %q", owner)
	}
	replacement := ownerFixture("alice", false)
	if !r.AddClient(replacement) {
		t.Fatal("host cannot reconnect")
	}
	r.expireOwnerTransfer("alice", oldGeneration)
	r.mu.RLock()
	owner = r.Owner
	pending := r.ownerTransferTimer != nil
	r.mu.RUnlock()
	if owner != "alice" || pending {
		t.Fatal("stale handoff timer took over after reconnect")
	}
	replacement.PermanentLeave = true
	r.RemoveClient(replacement)
	if r.Owner != "bob" {
		t.Fatalf("explicit departure should immediately transfer to bob: %q", r.Owner)
	}
}
func TestOwnerGraceExpiresToActiveNotSpectator(t *testing.T) {
	r := NewRoom("OWNER-EXPIRE")
	defer r.cancel()
	r.GameState.RoomType = "PRIVATE"
	r.GameState.GameMode = "SKETCH_RELAY"
	a, b, watch := ownerFixture("alice", false), ownerFixture("bob", false), ownerFixture("a-watch", true)
	r.AddClient(a)
	r.AddClient(b)
	r.mu.Lock()
	r.GameState.Status = domain.RoomInProgress
	r.GameState.Scores[a.Username] = 0
	r.GameState.Scores[b.Username] = 0
	r.mu.Unlock()
	r.AddClient(watch)
	r.RemoveClient(a)
	r.expireOwnerTransfer("alice", r.ownerTransferGeneration)
	if r.Owner != "bob" {
		t.Fatalf("expected playable owner, got %q", r.Owner)
	}
	b.PermanentLeave = true
	r.RemoveClient(b)
	if r.Owner != "" {
		t.Fatalf("spectator cannot be owner, got %q", r.Owner)
	}
	a2 := ownerFixture("alice", false)
	if !r.AddClient(a2) || a2.IsSpectator || r.Owner != "alice" {
		t.Fatal("returning player cannot restore playable owner")
	}
}
func TestWatchOnlyCannotPromote(t *testing.T) {
	r := NewRoom("WATCH")
	defer r.cancel()
	r.GameState.RoomType = "PUBLIC"
	c := ownerFixture("watch", true)
	c.WatchOnly = true
	r.Clients[c] = true
	r.AcceptPromotion(c)
	if !c.IsSpectator || r.Owner != "" {
		t.Fatal("watch-only client promoted")
	}
}

func TestOwnerGraceSurvivesLobbyNavigation(t *testing.T) {
	r := NewRoom("LOBBY-GRACE")
	defer r.cancel()
	r.GameState.RoomType = "PRIVATE"
	r.GameState.GameMode = "CLOUDHOP_CREW"
	a, b := ownerFixture("alice", false), ownerFixture("bob", false)
	r.AddClient(a)
	r.AddClient(b)
	r.RemoveClient(a)
	r.mu.RLock()
	owner, pending := r.Owner, r.ownerTransferTimer != nil
	r.mu.RUnlock()
	if owner != "alice" || !pending {
		t.Fatal("waiting host lost ownership on temporary disconnect")
	}
	replacement := ownerFixture("alice", false)
	if !r.AddClient(replacement) {
		t.Fatal("owner could not rejoin")
	}
	r.mu.RLock()
	owner, pending = r.Owner, r.ownerTransferTimer != nil
	r.mu.RUnlock()
	if owner != "alice" || pending {
		t.Fatal("reconnect did not cancel planned handoff")
	}
}
