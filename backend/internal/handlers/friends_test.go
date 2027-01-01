package handlers

import (
	"briworld/internal/models"
	"briworld/internal/utils"
	"encoding/json"
	"errors"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
)

func sampleFriendRelationship(a, b uuid.UUID) models.FriendRelationship {
	low, high := friendPair(a, b)
	return models.FriendRelationship{UserLow: low, UserHigh: high, Status: friendNone}
}

func TestFriendCanonicalPairAndLifecycle(t *testing.T) {
	a, b := uuid.New(), uuid.New()
	now := time.Now().UTC()
	lo, hi := friendPair(a, b)
	lo2, hi2 := friendPair(b, a)
	if lo != lo2 || hi != hi2 || lo == hi {
		t.Fatal("pair not canonical")
	}
	r := sampleFriendRelationship(a, b)
	if changed, err := performFriendTransition(&r, a, a, "request", now); changed || err == nil {
		t.Fatal("self request accepted")
	}
	if changed, err := performFriendTransition(&r, uuid.New(), b, "request", now); changed || err == nil {
		t.Fatal("nonmember changed relationship")
	}
	if changed, err := performFriendTransition(&r, a, b, "request", now); !changed || err != nil {
		t.Fatal("initial request failed", err)
	}
	r.UpdatedAt = now
	if changed, err := performFriendTransition(&r, a, b, "request", now); changed || err != nil {
		t.Fatal("duplicate request not idempotent", err)
	}
	if changed, err := performFriendTransition(&r, a, b, "accept", now); changed || err == nil {
		t.Fatal("sender accepted their own request")
	}
	if changed, err := performFriendTransition(&r, b, a, "request", now); changed || err == nil {
		t.Fatal("crossed request should require explicit acceptance")
	}
	if state, visible := friendVisibleState(r, a, now); state != "outgoing" || !visible {
		t.Fatal("incorrect outgoing state")
	}
	if state, visible := friendVisibleState(r, b, now); state != "incoming" || !visible {
		t.Fatal("incorrect incoming state")
	}
	if changed, err := performFriendTransition(&r, b, a, "accept", now); !changed || err != nil {
		t.Fatal("recipient acceptance failed", err)
	}
	if changed, err := performFriendTransition(&r, b, a, "accept", now); changed || err != nil {
		t.Fatal("duplicate acceptance not idempotent")
	}
	for _, id := range []uuid.UUID{a, b} {
		if state, visible := friendVisibleState(r, id, now); state != "friend" || !visible {
			t.Fatal("friendship not mutual")
		}
	}
	if changed, err := performFriendTransition(&r, a, b, "cancel", now); changed || err == nil {
		t.Fatal("sender cancelled accepted relationship")
	}
	if changed, err := performFriendTransition(&r, a, b, "remove", now); !changed || err != nil {
		t.Fatal("remove failed", err)
	}
	r.UpdatedAt = now
	if changed, err := performFriendTransition(&r, b, a, "request", now.Add(time.Minute)); changed || !errors.Is(err, errFriendRate) {
		t.Fatal("cooldown bypassed")
	}
	if changed, err := performFriendTransition(&r, b, a, "request", now.Add(friendCooldown+time.Second)); !changed || err != nil {
		t.Fatal("expired cooldown did not permit request", err)
	}
}

func TestFriendBlockPrivacyAndExpiredRequest(t *testing.T) {
	a, b := uuid.New(), uuid.New()
	now := time.Now().UTC()
	r := sampleFriendRelationship(a, b)
	r.Status = friendAccepted
	if changed, err := performFriendTransition(&r, a, b, "block", now); !changed || err != nil {
		t.Fatal("block failed", err)
	}
	if r.Status != friendNone || !friendOwnBlock(r, a) || friendOwnBlock(r, b) {
		t.Fatal("block not directional")
	}
	if state, visible := friendVisibleState(r, a, now); state != "blocked" || !visible {
		t.Fatal("own block unavailable")
	}
	if state, visible := friendVisibleState(r, b, now); state != "" || visible {
		t.Fatal("block disclosed")
	}
	for _, action := range []string{"request", "accept", "decline", "cancel", "remove"} {
		if changed, err := performFriendTransition(&r, b, a, action, now); changed || !errors.Is(err, errFriendUnavailable) {
			t.Fatal("blocked player changed relationship", action, err)
		}
	}
	if changed, err := performFriendTransition(&r, b, a, "unblock", now); changed || err != nil || !friendOwnBlock(r, a) {
		t.Fatal("peer unblocked another player's block")
	}
	if changed, err := performFriendTransition(&r, b, a, "block", now); !changed || err != nil {
		t.Fatal("independent block failed")
	}
	if changed, err := performFriendTransition(&r, a, b, "unblock", now); !changed || err != nil || !friendOwnBlock(r, b) {
		t.Fatal("mutual block overwritten")
	}
	if _, visible := friendVisibleState(r, a, now); visible {
		t.Fatal("other block disclosed")
	}
	if changed, err := performFriendTransition(&r, b, a, "unblock", now); !changed || err != nil || friendIsBlocked(r) {
		t.Fatal("unblock failed")
	}
	if r.Status != friendNone {
		t.Fatal("unblock resurrected friendship")
	}
	r.Status = friendPending
	r.RequestedBy = &a
	r.UpdatedAt = now.Add(-friendPendingTTL)
	if friendState(r, now) != friendNone {
		t.Fatal("stale request appears pending")
	}
	if changed, err := performFriendTransition(&r, b, a, "accept", now); changed || err == nil {
		t.Fatal("expired request accepted")
	}
}

func TestFriendDeclineAndCancelDirection(t *testing.T) {
	a, b := uuid.New(), uuid.New()
	now := time.Now().UTC()
	for _, action := range []string{"decline", "cancel"} {
		r := sampleFriendRelationship(a, b)
		_, _ = performFriendTransition(&r, a, b, "request", now)
		r.UpdatedAt = now
		actor, peer := b, a
		if action == "cancel" {
			actor, peer = a, b
		}
		if changed, err := performFriendTransition(&r, peer, actor, action, now); changed || err == nil {
			t.Fatal("incorrect direction allowed", action)
		}
		if changed, err := performFriendTransition(&r, actor, peer, action, now); !changed || err != nil || r.Status != friendNone {
			t.Fatal("valid transition refused", action, err)
		}
	}
}

func TestFriendInviteResponseNeverLeaksRoomCode(t *testing.T) {
	id := uuid.New()
	sender := uuid.New()
	recipient := uuid.New()
	model := models.FriendInvitation{ID: id, SenderID: sender, RecipientID: recipient, RoomCode: "ABC234", Mode: "FLAG", Status: invitePending, ExpiresAt: time.Now().Add(inviteTTL)}
	raw, err := json.Marshal(model)
	if err != nil || string(raw) != "{}" {
		t.Fatal("database invitation model serializes private metadata", string(raw))
	}
	view := friendInviteView{ID: id, Sender: friendPublic{ID: sender, Username: "flack"}, Mode: "FLAG", ExpiresAt: model.ExpiresAt}
	raw, err = json.Marshal(view)
	if err != nil {
		t.Fatal(err)
	}
	for _, secret := range []string{"ABC234", "room_code", "recipient_id", recipient.String(), "email", "session", "token"} {
		if strings.Contains(string(raw), secret) {
			t.Fatal("invite listing includes private metadata", secret)
		}
	}
	for _, code := range []string{"ABC234", "JKLMNP", "XYZ789"} {
		if !friendRoomCodePattern.MatchString(code) {
			t.Fatal("valid room code rejected", code)
		}
	}
	for _, code := range []string{"PUBLIC_FLAG_ABC234", "ABC01I", "abc234", "ABCDEFG", "ABC23"} {
		if friendRoomCodePattern.MatchString(code) {
			t.Fatal("bad room code accepted", code)
		}
	}
}
func TestFriendRoutesRequireAuthentication(t *testing.T) {
	app := fiber.New()
	RegisterFriendRoutes(app.Group("/api/v2"), nil, "test-key")
	cases := []struct{ method, path string }{
		{"GET", "/api/v2/friends"}, {"GET", "/api/v2/friends/lookup?username=friend"},
		{"POST", "/api/v2/friends/request"}, {"POST", "/api/v2/friends/" + uuid.NewString() + "/accept"},
		{"POST", "/api/v2/friends/" + uuid.NewString() + "/block"}, {"POST", "/api/v2/friends/invites"},
		{"POST", "/api/v2/friends/invites/" + uuid.NewString() + "/accept"}, {"POST", "/api/v2/friends/invites/" + uuid.NewString() + "/decline"},
	}
	for _, tc := range cases {
		for _, token := range []string{"", "invalid"} {
			req := httptest.NewRequest(tc.method, tc.path, strings.NewReader("{}"))
			req.Header.Set("Content-Type", "application/json")
			if token != "" {
				req.Header.Set("Authorization", "Bearer "+token)
			}
			res, err := app.Test(req)
			if err != nil || res.StatusCode != 401 {
				t.Fatalf("%s %s with %q expected 401, got %v %v", tc.method, tc.path, token, res, err)
			}
		}
	}
	token, err := utils.GenerateJWT(uuid.NewString(), "inactive", "none@example.invalid", "test-key", 60)
	if err != nil {
		t.Fatal(err)
	}
	req := httptest.NewRequest("GET", "/api/v2/friends", nil)
	req.Header.Set("Authorization", "Bearer "+token)
	res, err := app.Test(req)
	if err != nil || (res.StatusCode != 401 && res.StatusCode != 503) {
		t.Fatalf("signed token without active account check: response=%v err=%v", res, err)
	}
}
