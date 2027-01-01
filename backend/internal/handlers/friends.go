package handlers

import (
	"briworld/internal/middleware"
	"briworld/internal/models"
	"briworld/internal/ws"
	"context"
	"errors"
	"regexp"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/limiter"
	"github.com/google/uuid"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

const (
	friendNone        = "none"
	friendPending     = "pending"
	friendAccepted    = "accepted"
	invitePending     = "pending"
	inviteAccepted    = "accepted"
	inviteDeclined    = "declined"
	inviteRevoked     = "revoked"
	maxFriendships    = 100
	maxFriendIncoming = 30
	maxFriendOutgoing = 25
	maxFriendBlocks   = 100
	maxInviteOutgoing = 10
	maxInviteIncoming = 20
)

const (
	friendPendingTTL = 7 * 24 * time.Hour
	friendCooldown   = 24 * time.Hour
	inviteTTL        = 10 * time.Minute
)

var (
	errFriendUnavailable  = errors.New("Player or invitation unavailable")
	errFriendConflict     = errors.New("That action is not available")
	errFriendRate         = errors.New("Too many requests. Try again later")
	errFriendRoom         = errors.New("Private waiting room is unavailable")
	friendRoomCodePattern = regexp.MustCompile(`^[A-HJ-NP-Z2-9]{6}$`)
)

type friendPublic struct {
	ID       uuid.UUID `json:"id"`
	Username string    `json:"username"`
}

type friendInviteView struct {
	ID        uuid.UUID    `json:"id"`
	Sender    friendPublic `json:"sender"`
	Mode      string       `json:"mode"`
	ExpiresAt time.Time    `json:"expires_at"`
}

type friendListResponse struct {
	Friends  []friendPublic     `json:"friends"`
	Incoming []friendPublic     `json:"incoming"`
	Outgoing []friendPublic     `json:"outgoing"`
	Blocked  []friendPublic     `json:"blocked"`
	Invites  []friendInviteView `json:"invites"`
}

type friendHandler struct {
	db        *gorm.DB
	canInvite func(string, string) (string, bool)
}

// RegisterFriendRoutes registers only authenticated endpoints. Both rate
// limiters use the current account ID rather than a client-provided username.
func RegisterFriendRoutes(api fiber.Router, db *gorm.DB, secret string) {
	h := &friendHandler{db: db, canInvite: ws.CanInviteToRoom}
	key := func(c *fiber.Ctx) string {
		if id, ok := c.Locals("user_id").(uuid.UUID); ok {
			return id.String()
		}
		return c.IP()
	}
	limited := func(max int) fiber.Handler {
		return limiter.New(limiter.Config{Max: max, Expiration: time.Minute, KeyGenerator: key, LimitReached: func(c *fiber.Ctx) error {
			return c.Status(429).JSON(fiber.Map{"error": "Too many requests. Try again later"})
		}})
	}
	group := api.Group("/friends", middleware.AuthMiddleware(secret), limited(60), h.active)
	readLimit := limited(45)
	writeLimit := limited(14)
	inviteLimit := limited(8)
	group.Get("/", readLimit, h.list)
	group.Get("/lookup", readLimit, h.lookup)
	group.Post("/request", writeLimit, h.request)
	group.Post("/invites", writeLimit, inviteLimit, h.sendInvite)
	group.Post("/invites/:inviteId/accept", writeLimit, inviteLimit, h.acceptInvite)
	group.Post("/invites/:inviteId/decline", writeLimit, inviteLimit, h.declineInvite)
	for _, action := range []string{"accept", "decline", "cancel", "remove", "block", "unblock"} {
		action := action
		group.Post("/:peerId/"+action, writeLimit, func(c *fiber.Ctx) error { return h.relationshipAction(c, action) })
	}
}
func friendActor(c *fiber.Ctx) uuid.UUID { id, _ := c.Locals("user_id").(uuid.UUID); return id }
func (h *friendHandler) active(c *fiber.Ctx) error {
	id := friendActor(c)
	if id == uuid.Nil || h.db == nil {
		return c.Status(401).JSON(fiber.Map{"error": "Sign in to continue"})
	}
	ctx, cancel := context.WithTimeout(c.UserContext(), 5*time.Second)
	defer cancel()
	var user models.User
	if err := h.db.WithContext(ctx).Select("id", "is_active").Where("id = ? AND is_active = ?", id, true).First(&user).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return c.Status(401).JSON(fiber.Map{"error": "Sign in to continue"})
		}
		return c.Status(503).JSON(fiber.Map{"error": "Friends are temporarily unavailable"})
	}
	c.Set("Cache-Control", "no-store")
	return c.Next()
}

func friendError(c *fiber.Ctx, err error) error {
	switch {
	case errors.Is(err, errFriendUnavailable), errors.Is(err, gorm.ErrRecordNotFound):
		return c.Status(404).JSON(fiber.Map{"error": errFriendUnavailable.Error()})
	case errors.Is(err, errFriendRate):
		return c.Status(429).JSON(fiber.Map{"error": errFriendRate.Error()})
	case errors.Is(err, errFriendConflict), errors.Is(err, errFriendRoom):
		return c.Status(409).JSON(fiber.Map{"error": err.Error()})
	default:
		return c.Status(503).JSON(fiber.Map{"error": "Friends are temporarily unavailable"})
	}
}
func friendBad(c *fiber.Ctx) error { return c.Status(400).JSON(fiber.Map{"error": "Invalid request"}) }
func friendOK(c *fiber.Ctx) error  { return c.JSON(fiber.Map{"success": true}) }
func friendPair(a, b uuid.UUID) (uuid.UUID, uuid.UUID) {
	if a.String() < b.String() {
		return a, b
	}
	return b, a
}
func validFriendPeer(actor, peer uuid.UUID) bool {
	return actor != uuid.Nil && peer != uuid.Nil && actor != peer
}
func friendOwnBlock(r models.FriendRelationship, id uuid.UUID) bool {
	if id == r.UserLow {
		return r.LowBlocked
	}
	return id == r.UserHigh && r.HighBlocked
}
func friendIsBlocked(r models.FriendRelationship) bool { return r.LowBlocked || r.HighBlocked }
func friendPeer(r models.FriendRelationship, id uuid.UUID) uuid.UUID {
	if r.UserLow == id {
		return r.UserHigh
	}
	return r.UserLow
}
func friendState(r models.FriendRelationship, now time.Time) string {
	if r.Status == friendPending && !r.UpdatedAt.After(now.Add(-friendPendingTTL)) {
		return friendNone
	}
	return r.Status
}
func friendVisibleState(r models.FriendRelationship, actor uuid.UUID, now time.Time) (string, bool) {
	// The blocker may see their own block. The blocked person cannot learn
	// whether the other account blocked them from lookup, list, or actions.
	if friendOwnBlock(r, actor) {
		return "blocked", true
	}
	if friendIsBlocked(r) {
		return "", false
	}
	switch friendState(r, now) {
	case friendAccepted:
		return "friend", true
	case friendPending:
		if r.RequestedBy != nil && *r.RequestedBy == actor {
			return "outgoing", true
		}
		return "incoming", true
	default:
		return friendNone, true
	}
}

// Lock both account rows in UUID order. Every pair-changing action, block,
// acceptance and invitation acquires the same locks, including the absent-row
// case. The composite primary key makes duplicate pairs impossible in Postgres.
func lockFriendPair(tx *gorm.DB, actor, peer uuid.UUID) ([]models.User, error) {
	if !validFriendPeer(actor, peer) {
		return nil, errFriendUnavailable
	}
	low, high := friendPair(actor, peer)
	var users []models.User
	if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Select("id", "username", "is_active").Where("id IN ?", []uuid.UUID{low, high}).Order("id ASC").Find(&users).Error; err != nil {
		return nil, err
	}
	if len(users) != 2 || !users[0].IsActive || !users[1].IsActive {
		return nil, errFriendUnavailable
	}
	return users, nil
}
func loadFriendPair(tx *gorm.DB, actor, peer uuid.UUID) (models.FriendRelationship, bool, error) {
	low, high := friendPair(actor, peer)
	r := models.FriendRelationship{UserLow: low, UserHigh: high, Status: friendNone}
	err := tx.Where("user_low = ? AND user_high = ?", low, high).First(&r).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return r, false, nil
	}
	return r, err == nil, err
}
func friendCount(tx *gorm.DB, id uuid.UUID, state string, now time.Time) (int64, error) {
	q := tx.Model(&models.FriendRelationship{}).Where("(user_low = ? OR user_high = ?) AND low_blocked = FALSE AND high_blocked = FALSE", id, id)
	switch state {
	case "incoming":
		q = q.Where("status = ? AND requested_by <> ? AND updated_at > ?", friendPending, id, now.Add(-friendPendingTTL))
	case "outgoing":
		q = q.Where("status = ? AND requested_by = ? AND updated_at > ?", friendPending, id, now.Add(-friendPendingTTL))
	case "accepted":
		q = q.Where("status = ?", friendAccepted)
	default:
		return 0, errFriendConflict
	}
	var count int64
	err := q.Count(&count).Error
	return count, err
}

func performFriendTransition(r *models.FriendRelationship, actor, peer uuid.UUID, action string, now time.Time) (bool, error) {
	if !validFriendPeer(actor, peer) || (actor != r.UserLow && actor != r.UserHigh) || friendPeer(*r, actor) != peer {
		return false, errFriendUnavailable
	}
	ownBlock := friendOwnBlock(*r, actor)
	if action == "block" || action == "unblock" {
		want := action == "block"
		if ownBlock == want {
			return false, nil
		}
		if actor == r.UserLow {
			r.LowBlocked = want
		} else {
			r.HighBlocked = want
		}
		r.Status = friendNone
		r.RequestedBy = nil
		return true, nil
	}
	if friendIsBlocked(*r) {
		return false, errFriendUnavailable
	}
	state := friendState(*r, now)
	requestedByActor := r.RequestedBy != nil && *r.RequestedBy == actor
	switch action {
	case "request":
		if state == friendAccepted || (state == friendPending && requestedByActor) {
			return false, nil
		}
		if state == friendPending {
			return false, errFriendConflict
		}
		if r.Status == friendNone && !r.UpdatedAt.IsZero() && r.UpdatedAt.After(now.Add(-friendCooldown)) {
			return false, errFriendRate
		}
		r.Status = friendPending
		requester := actor
		r.RequestedBy = &requester
	case "accept":
		if state == friendAccepted {
			return false, nil
		}
		if state != friendPending || requestedByActor || r.RequestedBy == nil {
			return false, errFriendConflict
		}
		r.Status = friendAccepted
	case "decline":
		if state == friendNone {
			return false, nil
		}
		if state != friendPending || requestedByActor || r.RequestedBy == nil {
			return false, errFriendConflict
		}
		r.Status = friendNone
	case "cancel":
		if state == friendNone {
			return false, nil
		}
		if state != friendPending || !requestedByActor {
			return false, errFriendConflict
		}
		r.Status = friendNone
	case "remove":
		if state == friendNone {
			return false, nil
		}
		if state != friendAccepted {
			return false, errFriendConflict
		}
		r.Status = friendNone
	default:
		return false, errFriendConflict
	}
	return true, nil
}

func (h *friendHandler) changeRelationship(c *fiber.Ctx, peer uuid.UUID, action string) error {
	actor := friendActor(c)
	if !validFriendPeer(actor, peer) {
		return friendBad(c)
	}
	ctx, cancel := context.WithTimeout(c.UserContext(), 6*time.Second)
	defer cancel()
	now := time.Now().UTC()
	err := h.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if _, err := lockFriendPair(tx, actor, peer); err != nil {
			return err
		}
		r, exists, err := loadFriendPair(tx, actor, peer)
		if err != nil {
			return err
		}
		if !exists && action != "request" && action != "block" && action != "unblock" {
			return errFriendUnavailable
		}
		changed, err := performFriendTransition(&r, actor, peer, action, now)
		if err != nil || !changed {
			return err
		}
		if action == "request" || action == "accept" {
			for _, id := range []uuid.UUID{actor, peer} {
				n, err := friendCount(tx, id, "accepted", now)
				if err != nil {
					return err
				}
				if n >= maxFriendships {
					return errFriendRate
				}
			}
		}
		if action == "request" {
			for _, entry := range []struct {
				id    uuid.UUID
				state string
				max   int64
			}{{actor, "outgoing", maxFriendOutgoing}, {peer, "incoming", maxFriendIncoming}} {
				n, err := friendCount(tx, entry.id, entry.state, now)
				if err != nil {
					return err
				}
				if n >= entry.max {
					return errFriendRate
				}
			}
			// Persistent per-account rate bound survives process restarts. It
			// counts recent outgoing attempts, including cancelled/declined ones.
			var recent int64
			if err := tx.Model(&models.FriendRelationship{}).Where("requested_by = ? AND updated_at > ?", actor, now.Add(-time.Hour)).Count(&recent).Error; err != nil {
				return err
			}
			if recent >= 15 {
				return errFriendRate
			}
		}
		if action == "block" {
			var count int64
			if err := tx.Model(&models.FriendRelationship{}).Where("(user_low = ? AND low_blocked = TRUE) OR (user_high = ? AND high_blocked = TRUE)", actor, actor).Count(&count).Error; err != nil {
				return err
			}
			if count >= maxFriendBlocks {
				return errFriendRate
			}
		}
		// Explicitly select every field: GORM's struct Updates omit zero
		// booleans, which would make unblocking ineffective otherwise.
		if exists {
			if err := tx.Model(&models.FriendRelationship{}).Where("user_low = ? AND user_high = ?", r.UserLow, r.UserHigh).Updates(map[string]any{"requested_by": r.RequestedBy, "status": r.Status, "low_blocked": r.LowBlocked, "high_blocked": r.HighBlocked, "updated_at": now}).Error; err != nil {
				return err
			}
		} else {
			r.CreatedAt = now
			r.UpdatedAt = now
			if err := tx.Create(&r).Error; err != nil {
				return err
			}
		}
		// Keep the terminal cooldown and active requests, but opportunistically
		// prune older no-block rows involving the calling account. All other
		// writers of those pairs must lock this account as well, so pruning
		// cannot race a concurrent request, acceptance or block.
		if action == "request" {
			if err := tx.Delete(&models.FriendRelationship{}, "(user_low = ? OR user_high = ?) AND low_blocked = FALSE AND high_blocked = FALSE AND NOT (user_low = ? AND user_high = ?) AND ((status = ? AND updated_at < ?) OR (status = ? AND updated_at < ?))", actor, actor, r.UserLow, r.UserHigh, friendNone, now.Add(-friendCooldown), friendPending, now.Add(-friendPendingTTL)).Error; err != nil {
				return err
			}
		}
		if action == "block" || action == "remove" {
			if err := tx.Model(&models.FriendInvitation{}).Where("((sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?)) AND status IN ?", actor, peer, peer, actor, []string{invitePending, inviteAccepted}).Updates(map[string]any{"status": inviteRevoked, "updated_at": now}).Error; err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return friendError(c, err)
	}
	return friendOK(c)
}
func (h *friendHandler) request(c *fiber.Ctx) error {
	var req struct {
		TargetID string `json:"target_id"`
	}
	if len(c.Body()) > 512 || c.BodyParser(&req) != nil {
		return friendBad(c)
	}
	peer, err := uuid.Parse(req.TargetID)
	if err != nil {
		return friendBad(c)
	}
	return h.changeRelationship(c, peer, "request")
}
func (h *friendHandler) relationshipAction(c *fiber.Ctx, action string) error {
	peer, err := uuid.Parse(c.Params("peerId"))
	if err != nil {
		return friendBad(c)
	}
	return h.changeRelationship(c, peer, action)
}

func (h *friendHandler) lookup(c *fiber.Ctx) error {
	actor := friendActor(c)
	name := strings.TrimSpace(c.Query("username"))
	if name == "" || len(name) > 128 || len([]rune(name)) > 32 || strings.ContainsAny(name, "\x00\r\n\t") {
		return friendBad(c)
	}
	ctx, cancel := context.WithTimeout(c.UserContext(), 5*time.Second)
	defer cancel()
	db := h.db.WithContext(ctx)
	// Exact username equality only. No fuzzy matching or user enumeration.
	var user models.User
	if err := db.Select("id", "username").Where("username = ? AND is_active = ?", name, true).First(&user).Error; err != nil {
		return friendError(c, err)
	}
	if user.ID == actor {
		return friendError(c, errFriendUnavailable)
	}
	r, _, err := loadFriendPair(db, actor, user.ID)
	if err != nil {
		return friendError(c, err)
	}
	state, visible := friendVisibleState(r, actor, time.Now().UTC())
	if !visible || state == "blocked" {
		return friendError(c, errFriendUnavailable)
	}
	return c.JSON(fiber.Map{"user": friendPublic{ID: user.ID, Username: user.Username}, "relationship": state})
}

func (h *friendHandler) list(c *fiber.Ctx) error {
	actor := friendActor(c)
	ctx, cancel := context.WithTimeout(c.UserContext(), 5*time.Second)
	defer cancel()
	db := h.db.WithContext(ctx)
	now := time.Now().UTC()
	var rows []models.FriendRelationship
	if err := db.Where("(user_low = ? OR user_high = ?)", actor, actor).Where("(status = ? OR (status = ? AND updated_at > ?) OR (user_low = ? AND low_blocked = TRUE) OR (user_high = ? AND high_blocked = TRUE))", friendAccepted, friendPending, now.Add(-friendPendingTTL), actor, actor).Order("updated_at DESC, user_low ASC, user_high ASC").Limit(maxFriendships + maxFriendIncoming + maxFriendOutgoing + maxFriendBlocks).Find(&rows).Error; err != nil {
		return friendError(c, err)
	}
	ids := []uuid.UUID{}
	for _, r := range rows {
		ids = append(ids, friendPeer(r, actor))
	}
	peers := map[uuid.UUID]friendPublic{}
	if len(ids) > 0 {
		var users []models.User
		if err := db.Select("id", "username").Where("id IN ? AND is_active = ?", ids, true).Find(&users).Error; err != nil {
			return friendError(c, err)
		}
		for _, u := range users {
			peers[u.ID] = friendPublic{ID: u.ID, Username: u.Username}
		}
	}
	response := friendListResponse{Friends: []friendPublic{}, Incoming: []friendPublic{}, Outgoing: []friendPublic{}, Blocked: []friendPublic{}, Invites: []friendInviteView{}}
	accepted := map[uuid.UUID]friendPublic{}
	for _, r := range rows {
		peer, ok := peers[friendPeer(r, actor)]
		if !ok {
			continue
		}
		state, visible := friendVisibleState(r, actor, now)
		if !visible {
			continue
		}
		switch state {
		case "friend":
			response.Friends = append(response.Friends, peer)
			accepted[peer.ID] = peer
		case "incoming":
			response.Incoming = append(response.Incoming, peer)
		case "outgoing":
			response.Outgoing = append(response.Outgoing, peer)
		case "blocked":
			response.Blocked = append(response.Blocked, peer)
		}
	}
	var invites []models.FriendInvitation
	if err := db.Where("recipient_id = ? AND status = ? AND expires_at > ?", actor, invitePending, now).Order("created_at DESC").Limit(maxInviteIncoming).Find(&invites).Error; err != nil {
		return friendError(c, err)
	}
	for _, inv := range invites {
		if sender, ok := accepted[inv.SenderID]; ok {
			// Do not expose room codes, outgoing decisions or other accounts' invitations.
			response.Invites = append(response.Invites, friendInviteView{ID: inv.ID, Sender: sender, Mode: inv.Mode, ExpiresAt: inv.ExpiresAt})
		}
	}
	return c.JSON(response)
}
func friendIsAccepted(tx *gorm.DB, actor, peer uuid.UUID) error {
	r, exists, err := loadFriendPair(tx, actor, peer)
	if err != nil {
		return err
	}
	if !exists || friendIsBlocked(r) || r.Status != friendAccepted {
		return errFriendUnavailable
	}
	return nil
}
func (h *friendHandler) sendInvite(c *fiber.Ctx) error {
	actor := friendActor(c)
	var req struct {
		FriendID string `json:"friend_id"`
		RoomCode string `json:"room_code"`
	}
	if len(c.Body()) > 512 || c.BodyParser(&req) != nil {
		return friendBad(c)
	}
	peer, err := uuid.Parse(req.FriendID)
	if err != nil || !validFriendPeer(actor, peer) || !friendRoomCodePattern.MatchString(req.RoomCode) {
		return friendBad(c)
	}
	// Check the live room outside DB row locks to avoid lock inversion with
	// the websocket runtime; acceptance independently revalidates it.
	mode, ok := h.canInvite(req.RoomCode, actor.String())
	if !ok {
		return friendError(c, errFriendRoom)
	}
	ctx, cancel := context.WithTimeout(c.UserContext(), 6*time.Second)
	defer cancel()
	now := time.Now().UTC()
	err = h.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if _, err := lockFriendPair(tx, actor, peer); err != nil {
			return err
		}
		if err := friendIsAccepted(tx, actor, peer); err != nil {
			return err
		}
		var prior models.FriendInvitation
		err := tx.Where("sender_id = ? AND recipient_id = ? AND room_code = ?", actor, peer, req.RoomCode).First(&prior).Error
		if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		}
		if err == nil && prior.ExpiresAt.After(now) {
			// Deliberately identical responses for already pending/declined/
			// accepted invitations; no recipient decision is disclosed.
			return nil
		}
		// Bound pending work for both accounts, plus durable rate by sender.
		for _, limit := range []struct {
			field string
			id    uuid.UUID
			max   int64
		}{{"sender_id", actor, maxInviteOutgoing}, {"recipient_id", peer, maxInviteIncoming}} {
			var n int64
			if err := tx.Model(&models.FriendInvitation{}).Where(limit.field+" = ? AND status = ? AND expires_at > ?", limit.id, invitePending, now).Count(&n).Error; err != nil {
				return err
			}
			if n >= limit.max {
				return errFriendRate
			}
		}
		var recent int64
		if err := tx.Model(&models.FriendInvitation{}).Where("sender_id = ? AND created_at > ?", actor, now.Add(-time.Hour)).Count(&recent).Error; err != nil {
			return err
		}
		if recent >= 20 {
			return errFriendRate
		}
		// Rotating the invitation ID prevents an expired notification from
		// accepting a different issuance when the same room is invited again.
		if prior.ID != uuid.Nil {
			if err := tx.Delete(&models.FriendInvitation{}, "id = ?", prior.ID).Error; err != nil {
				return err
			}
		}
		// Retain recent history for rate limiting but remove old expired
		// invitations generated by this sender to bound stale room codes.
		if err := tx.Delete(&models.FriendInvitation{}, "sender_id = ? AND expires_at < ?", actor, now.Add(-24*time.Hour)).Error; err != nil {
			return err
		}
		return tx.Create(&models.FriendInvitation{ID: uuid.New(), SenderID: actor, RecipientID: peer, RoomCode: req.RoomCode, Mode: mode, Status: invitePending, ExpiresAt: now.Add(inviteTTL), CreatedAt: now, UpdatedAt: now}).Error
	})
	if err != nil {
		return friendError(c, err)
	}
	return friendOK(c)
}
func (h *friendHandler) acceptInvite(c *fiber.Ctx) error  { return h.respondInvite(c, true) }
func (h *friendHandler) declineInvite(c *fiber.Ctx) error { return h.respondInvite(c, false) }
func (h *friendHandler) respondInvite(c *fiber.Ctx, accept bool) error {
	actor := friendActor(c)
	id, err := uuid.Parse(c.Params("inviteId"))
	if err != nil {
		return friendBad(c)
	}
	ctx, cancel := context.WithTimeout(c.UserContext(), 6*time.Second)
	defer cancel()
	db := h.db.WithContext(ctx)
	now := time.Now().UTC()
	var initial models.FriendInvitation
	// Never load an invitation by ID alone. Only its intended recipient can
	// accept or decline it, and the response is generic when not found.
	targetStatus := inviteDeclined
	if accept {
		targetStatus = inviteAccepted
	}
	if err := db.Where("id = ? AND recipient_id = ? AND expires_at > ? AND status IN ?", id, actor, now, []string{invitePending, targetStatus}).First(&initial).Error; err != nil {
		return friendError(c, err)
	}
	if accept {
		if _, ok := h.canInvite(initial.RoomCode, initial.SenderID.String()); !ok {
			return friendError(c, errFriendRoom)
		}
	}
	var invite models.FriendInvitation
	var username string
	err = db.Transaction(func(tx *gorm.DB) error {
		users, err := lockFriendPair(tx, actor, initial.SenderID)
		if err != nil {
			return err
		}
		if err := friendIsAccepted(tx, actor, initial.SenderID); err != nil {
			return err
		}
		for _, u := range users {
			if u.ID == actor {
				username = u.Username
			}
		}
		if err := tx.Where("id = ? AND recipient_id = ? AND sender_id = ? AND expires_at > ?", id, actor, initial.SenderID, now).First(&invite).Error; err != nil {
			return err
		}
		target := inviteDeclined
		if accept {
			target = inviteAccepted
		}
		if invite.Status == target {
			return nil
		}
		if invite.Status != invitePending {
			return errFriendUnavailable
		}
		return tx.Model(&models.FriendInvitation{}).Where("id = ? AND status = ?", invite.ID, invitePending).Updates(map[string]any{"status": target, "updated_at": now}).Error
	})
	if err != nil {
		return friendError(c, err)
	}
	if !accept {
		return friendOK(c)
	}
	// The room could have closed while the DB transaction was in progress.
	// Do not disclose a stale room code; the WebSocket still validates room
	// membership and capacity at join time.
	mode, ok := h.canInvite(invite.RoomCode, invite.SenderID.String())
	if !ok {
		return friendError(c, errFriendRoom)
	}
	return c.JSON(fiber.Map{"success": true, "room_code": invite.RoomCode, "mode": mode, "username": username})
}
