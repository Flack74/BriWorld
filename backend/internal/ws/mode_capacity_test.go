package ws

import (
	"briworld/internal/domain"
	"bytes"
	"fmt"
	"testing"
	"time"
)

func TestNewModeCapacityDefaultsAndFeatureGate(t *testing.T) {
	t.Setenv("ARCADE_EIGHT_PLAYER_ROOMS", "")
	for m, s := range newModeCapacity {
		want := s.MaxPlayers
		if want > 6 {
			want = 6
		}
		if got := getMaxPlayersForMode(m); got != want {
			t.Fatalf("%s cap %d, want %d", m, got, want)
		}
		if minPlayersForMode(m, "PRIVATE") != s.MinMultiplayer {
			t.Fatal("min mismatch")
		}
		if !IsSupportedMode(m, "PRIVATE") || !IsSupportedMode(m, "PUBLIC") || !IsPartyMode(m) {
			t.Fatalf("mode unavailable: %s", m)
		}
	}
	t.Setenv("ARCADE_EIGHT_PLAYER_ROOMS", "true")
	for m, s := range newModeCapacity {
		if getMaxPlayersForMode(m) != s.MaxPlayers {
			t.Fatalf("expanded cap wrong: %s", m)
		}
	}
	if getMaxPlayersForMode("FLAG") != 6 || getMaxPlayersForMode("TUMBLEWOOD") != 4 {
		t.Fatal("existing/smaller modes expanded")
	}
}

func TestArcadeMinimumBlocksPrematureStart(t *testing.T) {
	r := NewRoom("MINPLAYERS")
	defer r.cancel()
	r.GameState.GameMode = "MIDNIGHT_MUSEUM"
	r.GameState.RoomType = "PRIVATE"
	a := fixtureMember(r, "A")
	r.Owner = "A"
	fixtureMember(r, "B")
	r.StartGame("A")
	if r.GameState.Status != domain.RoomWaiting {
		t.Fatal("game began below minimum")
	}
	select {
	case raw := <-a.Send:
		if !bytes.Contains(raw, []byte("at least 4")) {
			t.Fatalf("bad reason %s", raw)
		}
	case <-time.After(time.Second):
		t.Fatal("minimum rejection missing")
	}
}
func TestArcadeEightPlayerJoinAndSpectator(t *testing.T) {
	t.Setenv("ARCADE_EIGHT_PLAYER_ROOMS", "true")
	r := NewRoom("ARCADE8")
	defer r.cancel()
	r.GameState.GameMode = "SKETCH_RELAY"
	r.GameState.RoomType = "PRIVATE"
	for i := 0; i < 9; i++ {
		c := &Client{Username: fmt.Sprintf("Arc%d", i), Principal: fmt.Sprintf("guest:%d", i), GameMode: "SKETCH_RELAY", RoomType: "PRIVATE", Send: make(chan []byte, 96)}
		if !r.AddClient(c) {
			t.Fatalf("client %d not admitted", i)
		}
		if c.IsSpectator != (i == 8) {
			t.Fatalf("wrong seat %d", i)
		}
		// Drain all pending updates so slow-client detection isn't the test subject.
		r.mu.RLock()
		for client := range r.Clients {
			for len(client.Send) > 0 {
				<-client.Send
			}
		}
		r.mu.RUnlock()
	}
	if len(r.GameState.Scores) != 8 {
		t.Fatalf("scoring roster: %d", len(r.GameState.Scores))
	}
}

func TestKnownMembershipCannotExceedSocketLimit(t *testing.T) {
	r := NewRoom("CAPSPECT")
	defer r.cancel()
	r.GameState.GameMode = "SKETCH_RELAY"
	r.GameState.RoomType = "PRIVATE"
	for i := 0; i < 12; i++ {
		name := fmt.Sprintf("Known%d", i)
		c := &Client{Username: name, Principal: name, GameMode: "SKETCH_RELAY", RoomType: "PRIVATE", Send: make(chan []byte, 96)}
		if !r.AddClient(c) {
			t.Fatalf("could not fill seat %d", i)
		}
		r.mu.RLock()
		for client := range r.Clients {
			for len(client.Send) > 0 {
				<-client.Send
			}
		}
		r.mu.RUnlock()
	}
	r.memberships["Reserved"] = "Reserved"
	extra := &Client{Username: "Reserved", Principal: "Reserved", GameMode: "SKETCH_RELAY", RoomType: "PRIVATE", Send: make(chan []byte, 96)}
	if r.AddClient(extra) {
		t.Fatal("stale membership bypassed 12 sockets")
	}
	if len(r.Clients) != 12 {
		t.Fatal("socket cap altered")
	}
}

func TestArcadeActionRatePerPlayerAndReconnect(t *testing.T) {
	r := NewRoom("RATE")
	defer r.cancel()
	r.GameState.GameMode = "TUMBLEWOOD"
	now := time.Now()
	for i := 0; i < 8; i++ {
		if !r.allowArcadeActionLocked("A", now) {
			t.Fatal("valid burst denied")
		}
	}
	if r.allowArcadeActionLocked("A", now) {
		t.Fatal("rate exceeded")
	}
	if !r.allowArcadeActionLocked("B", now) {
		t.Fatal("other player wrongly limited")
	}
	if !r.allowArcadeActionLocked("A", now.Add(time.Second)) {
		t.Fatal("rate did not refill")
	}
	r.GameState.GameMode = "CLOUDHOP_CREW"
	for i := 0; i < 2; i++ {
		if !r.allowArcadeActionLocked("C", now) {
			t.Fatal("valid replay denied")
		}
	}
	if r.allowArcadeActionLocked("C", now) {
		t.Fatal("replay flood allowed")
	}
}
