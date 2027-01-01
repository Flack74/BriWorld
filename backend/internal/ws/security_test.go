package ws

import (
	"briworld/internal/domain"
	"briworld/internal/game"
	"briworld/internal/utils"
	"encoding/json"
	"github.com/google/uuid"
	"strings"
	"sync"
	"testing"
	"time"
)

func secureRoom(t *testing.T) *Room {
	t.Helper()
	r := NewRoom("SEC_TEST")
	t.Cleanup(r.cancel)
	r.GameState.Status = domain.RoomInProgress
	r.GameState.RoundActive = true
	r.GameState.CurrentRound = 1
	r.GameState.TotalRounds = 10
	r.GameState.GameMode = "FLAG"
	r.GameState.RoomType = "PRIVATE"
	r.GameState.TimeRemaining = 15
	r.roundEpoch = 3
	r.GameState.Question = &game.Question{CountryName: "France", CountryCode: "FR", FlagCode: "FR", Type: "flag"}
	return r
}
func fixtureMember(r *Room, name string) *Client {
	c := &Client{Username: name, Principal: "guest:" + name, Send: make(chan []byte, 32)}
	r.Clients[c] = true
	r.memberships[name] = c.Principal
	r.GameState.Scores[name] = 0
	return c
}
func TestGuestIdentityBoundToNameAndGuestSigningKey(t *testing.T) {
	secret := "local-fixture-secret-never-production"
	good, err := utils.GenerateJWT(uuid.NewString(), "Guest1234", "", guestKey(secret), 3600)
	if err != nil {
		t.Fatal(err)
	}
	id, err := validateGuestIdentity(good, "Guest1234", secret)
	if err != nil || !strings.HasPrefix(id.Principal, "guest:") {
		t.Fatal("valid guest rejected")
	}
	if _, err := validateGuestIdentity(good, "Guest0000", secret); err == nil {
		t.Fatal("altered name accepted")
	}
	account, err := utils.GenerateJWT(uuid.NewString(), "Guest1234", "", secret, 3600)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := validateGuestIdentity(account, "Guest1234", secret); err == nil {
		t.Fatal("account token accepted as guest")
	}
	if _, err := utils.ValidateJWT(good, secret); err == nil {
		t.Fatal("guest token accepted as an account JWT")
	}
	expired, _ := utils.GenerateJWT(uuid.NewString(), "Guest1234", "", guestKey(secret), -2)
	if _, err := validateGuestIdentity(expired, "Guest1234", secret); err == nil {
		t.Fatal("expired token accepted")
	}
}
func TestRoundSnapshotDoesNotExposeAnswer(t *testing.T) {
	r := secureRoom(t)
	payload := r.BuildStatePayload()
	raw, _ := json.Marshal(payload)
	if strings.Contains(string(raw), "France") || strings.Contains(string(raw), `"FR"`) {
		t.Fatalf("solution in public payload: %s", raw)
	}
	if !strings.Contains(string(raw), "/api/v2/ws/flag/SEC_TEST/3") {
		t.Fatal("missing opaque flag prompt")
	}
}
func TestCompetingAnswersAwardOncePerPlayer(t *testing.T) {
	r := secureRoom(t)
	a := fixtureMember(r, "alice")
	b := fixtureMember(r, "bob")
	r.HandleAnswer(a, map[string]interface{}{"answer": "France", "round_id": 2})
	if r.GameState.Scores["alice"] != 0 {
		t.Fatal("stale round accepted")
	}
	var wg sync.WaitGroup
	for _, c := range []*Client{a, b, a, b} {
		wg.Add(1)
		go func(c *Client) {
			defer wg.Done()
			r.HandleAnswer(c, map[string]interface{}{"answer": "France", "round_id": 3})
		}(c)
	}
	wg.Wait()
	r.mu.RLock()
	total := r.GameState.Scores["alice"] + r.GameState.Scores["bob"]
	r.mu.RUnlock()
	if total != 200 {
		t.Fatalf("wanted one award per player, got %d", total)
	}
}
func TestSpectatorCannotScoreAndWrongAnswerDoesNotAward(t *testing.T) {
	r := secureRoom(t)
	a := fixtureMember(r, "alice")
	b := fixtureMember(r, "bob")
	b.IsSpectator = true
	r.HandleAnswer(b, map[string]interface{}{"answer": "France", "round_id": 3})
	r.HandleAnswer(a, map[string]interface{}{"answer": "Unknown", "round_id": 3})
	r.mu.RLock()
	defer r.mu.RUnlock()
	if r.GameState.Scores["alice"] != 0 || r.GameState.Scores["bob"] != 0 {
		t.Fatal("invalid score award")
	}
}
func TestGuestDifferentPrincipalCannotDisplaceExistingMember(t *testing.T) {
	r := NewRoom("COLLISION")
	defer r.cancel()
	a := &Client{Username: "Guest1234", Principal: "guest:a", Send: make(chan []byte, 32), GameMode: "FLAG", RoomType: "PRIVATE"}
	b := &Client{Username: a.Username, Principal: "guest:b", Send: make(chan []byte, 32), GameMode: "FLAG", RoomType: "PRIVATE"}
	r.AddClient(a)
	r.AddClient(b)
	r.mu.RLock()
	defer r.mu.RUnlock()
	if !r.Clients[a] || r.Clients[b] {
		t.Fatal("different principal displaced current player")
	}
}
func TestMemberCanPromoteWithoutDeadlock(t *testing.T) {
	r := NewRoom("PROMOTE")
	defer r.cancel()
	a := fixtureMember(r, "alice")
	a.IsSpectator = true
	done := make(chan struct{})
	go func() { r.AcceptPromotion(a); close(done) }()
	select {
	case <-done:
	case <-time.After(time.Second):
		t.Fatal("promotion deadlocked")
	}
	if a.IsSpectator {
		t.Fatal("promotion failed")
	}
}
func TestReadRateLimit(t *testing.T) {
	c := &Client{}
	now := time.Now()
	for i := 0; i < 20; i++ {
		if !c.allowMessage(now) {
			t.Fatal("premature rate limit")
		}
	}
	if c.allowMessage(now) || !c.allowMessage(now.Add(time.Second)) {
		t.Fatal("rate limit failed")
	}
}

func TestGuestDisplayNameRejectsHiddenFormatting(t *testing.T) {
	for _, name := range []string{"Alice\u200b", "Ali\u2066ce", "Ali\u202ece", "A\nlice"} {
		if validName(name) {
			t.Fatalf("unsafe guest display name accepted: %q", name)
		}
	}
	if !validName("Alice") {
		t.Fatal("normal guest name rejected")
	}
}
func TestMapClaimRejectsStaleEpochBeforeLookup(t *testing.T) {
	r := NewRoom("map-stale")
	defer r.cancel()
	c := &Client{Username: "Alice", Principal: "guest:alice", Send: make(chan []byte, 8)}
	r.Clients[c] = true
	r.GameState.GameMode = "WORLD_MAP"
	r.GameState.RoundActive = true
	r.GameState.Status = domain.RoomInProgress
	r.roundEpoch = 2
	r.HandleMapPaint(c, map[string]any{"country_code": "FR", "round_id": 1})
	if len(r.GameState.PaintedCountries) != 0 || len(c.Send) != 0 {
		t.Fatal("stale claim reached validation or state")
	}
}

func TestSharedClassicChoicesDoNotExposeCorrectAnswer(t *testing.T) {
	for _, roomType := range []string{"SINGLE", "PRIVATE", "PUBLIC"} {
		for _, mode := range []string{"FLAG", "SILHOUETTE"} {
			t.Run(roomType+"/"+mode, func(t *testing.T) {
				r := secureRoom(t)
				r.GameState.RoomType = roomType
				r.GameState.GameMode = mode
				q := r.GameState.Question
				q.Options = []string{"Japan", "France", "India", "Brazil"}
				if mode == "SILHOUETTE" {
					q.Type = "silhouette"
					q.FlagCode = ""
					q.Silhouette = "M10 20L30 40Z"
				}
				a := r.BuildStatePayload()["question"].(*game.Question)
				b := r.BuildStatePayload()["question"].(*game.Question)
				if len(a.Options) != 4 || len(b.Options) != 4 {
					t.Fatal("choices absent")
				}
				for i, option := range a.Options {
					if option != b.Options[i] || option != q.Options[i] {
						t.Fatal("choices reordered across snapshots")
					}
				}
				if a.CountryName != "" || a.CountryCode != "" || a.FlagCode != "" {
					t.Fatal("authoritative answer leaked")
				}
				if mode == "FLAG" && a.FlagURL != "/api/v2/ws/flag/SEC_TEST/3" {
					t.Fatal("flag identifier not opaque")
				}
				a.Options[0] = "modified"
				if q.Options[0] != "Japan" || b.Options[0] != "Japan" {
					t.Fatal("snapshot modified shared choices")
				}
			})
		}
	}
}

func TestMultiplayerChoiceLocksWrongFirstGuess(t *testing.T) {
	for _, roomType := range []string{"PRIVATE", "PUBLIC"} {
		t.Run(roomType, func(t *testing.T) {
			r := secureRoom(t)
			r.GameState.RoomType = roomType
			r.GameState.Question.Options = []string{"Japan", "France", "India", "Brazil"}
			a := fixtureMember(r, "alice")
			b := fixtureMember(r, "bob")
			r.HandleAnswer(a, map[string]interface{}{"answer": "Japan", "round_id": 3})
			r.HandleAnswer(a, map[string]interface{}{"answer": "France", "round_id": 3})
			r.HandleAnswer(b, map[string]interface{}{"answer": "France", "round_id": 3})
			r.mu.RLock()
			defer r.mu.RUnlock()
			if !r.GameState.Submitted["alice"] || r.GameState.Answered["alice"] || r.GameState.Scores["alice"] != 0 || r.GameState.Scores["bob"] <= 0 {
				t.Fatal("shared choices changed per-round single-answer scoring")
			}
		})
	}
}
