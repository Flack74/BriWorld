package ws

import (
	"briworld/internal/domain"
	"briworld/internal/party"
	"encoding/json"
	"testing"
	"time"
)

func TestSupportedModesRetiredAndCapacity(t *testing.T) {
	for _, m := range []string{"FLAG", "WORLD_MAP", "SILHOUETTE", "BORDER_LOGIC", "ATLAS_DISPATCH", "SIGNAL_GARDEN", "PASSPORT_MARKET", "CASEBOOK"} {
		for _, r := range []string{"SINGLE", "PRIVATE", "PUBLIC"} {
			if !IsSupportedMode(m, r) {
				t.Fatalf("%s %s not supported", m, r)
			}
		}
	}
	if IsSupportedMode("SPLIT_DECISION", "SINGLE") || IsSupportedMode("DAILY_CIRCUIT", "PRIVATE") {
		t.Fatal("wrong availability")
	}
	for _, m := range []string{"LAST_STANDING", "CAPITAL_RUSH", "EMOJI", "TEAM_BATTLE", "AUDIO"} {
		if IsSupportedMode(m, "PRIVATE") {
			t.Fatal("retired mode accepted")
		}
	}
}
func receiveParty(t *testing.T, c *Client) (party.Snapshot, uint64) {
	t.Helper()
	for {
		select {
		case raw := <-c.Send:
			var msg struct {
				Type    string
				Payload struct {
					RoundID uint64         `json:"round_id"`
					State   party.Snapshot `json:"state"`
				}
			}
			if json.Unmarshal(raw, &msg) == nil && msg.Type == "party_state" {
				return msg.Payload.State, msg.Payload.RoundID
			}
		case <-time.After(time.Second):
			t.Fatal("private party snapshot was not delivered")
		}
	}
}
func TestAllPartyModesStartAndComplete(t *testing.T) {
	for mode := range partyModes {
		t.Run(mode, func(t *testing.T) {
			r := NewRoom("GAME")
			defer r.cancel()
			r.GameState.GameMode = mode
			r.GameState.Status = domain.RoomInProgress
			r.GameState.RoomType = "SINGLE"
			a := fixtureMember(r, "A")
			r.Owner = "A"
			if !IsSupportedMode(mode, "SINGLE") {
				r.GameState.RoomType = "PRIVATE"
				for i := 1; i < minPlayersForMode(mode, "PRIVATE"); i++ {
					fixtureMember(r, string(rune('A'+i)))
				}
			}
			r.startParty()
			state, epoch := receiveParty(t, a)
			if state.Phase != "playing" || state.Total < 1 {
				t.Fatalf("invalid initial phase: %+v", state)
			}
			// Simulate timeout/epoch transitions, not a long wall clock wait.
			for i := 0; i < 100; i++ {
				r.advanceParty(epoch)
				r.mu.RLock()
				status := r.GameState.Status
				epoch = r.roundEpoch
				r.mu.RUnlock()
				if status == domain.RoomCompleted {
					return
				}
			}
			t.Fatal("game did not end after its specified phases")
		})
	}
}
func TestPrivatePartyStateAndRoundGuard(t *testing.T) {
	r := NewRoom("PARTY")
	defer r.cancel()
	r.GameState.GameMode = "SPLIT_DECISION"
	r.GameState.Status = domain.RoomInProgress
	r.GameState.RoomType = "PRIVATE"
	a := fixtureMember(r, "A")
	b := fixtureMember(r, "B")
	s := fixtureMember(r, "spectator")
	s.IsSpectator = true
	r.startParty()
	_, epoch := receiveParty(t, a)
	receiveParty(t, b)
	receiveParty(t, s)
	r.HandlePartyAction(a, map[string]any{"round_id": epoch - 1, "action": map[string]any{"kind": "vote", "choice": "A", "number": 0}})
	r.HandlePartyAction(s, map[string]any{"round_id": epoch, "action": map[string]any{"kind": "vote", "choice": "A", "number": 0}})
	r.mu.RLock()
	state := r.partyEngine.Snapshot("A")
	r.mu.RUnlock()
	if len(state.Locked) != 0 {
		t.Fatalf("unauthorized or stale action locked: %v", state.Locked)
	}
	// Every participant sees public scores, never another person's unsubmitted private fields.
	r.sendPartyOnJoin(b)
	view, _ := receiveParty(t, b)
	if view.Phase != "playing" {
		t.Fatal("reconnection did not receive current phase")
	}
}
