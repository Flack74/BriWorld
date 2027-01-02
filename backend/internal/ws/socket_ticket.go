package ws

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"github.com/gofiber/fiber/v2"
	"regexp"
	"strings"
	"sync"
	"time"
)

const socketTicketTTL = 30 * time.Second
const maxPendingSocketTickets = 1024

var validRoomCode = regexp.MustCompile(`^[A-Za-z0-9_-]{1,40}$`)

// A ticket is an opaque, short-lived, one-use credential scoped to the exact
// room and verified identity. It replaces long-lived account/guest JWTs in
// new browser WebSocket URLs. Retain legacy handshake support for rolling
// deployments and existing clients; invalid tickets never fall back to JWTs.
type socketScope struct {
	Room         string `json:"room"`
	Username     string `json:"username"`
	Session      string `json:"session"`
	Mode         string `json:"mode"`
	RoomType     string `json:"room_type"`
	JoinExisting bool   `json:"join_existing"`
	WatchOnly    bool   `json:"watch"`
}

func validSocketScope(s socketScope) bool {
	return validRoomCode.MatchString(s.Room) && validName(s.Username) && s.Session != "" && len(s.Session) <= 128 && IsSupportedMode(s.Mode, s.RoomType) && (!s.WatchOnly || s.RoomType == "PUBLIC")
}

type socketTicketEntry struct {
	scope    socketScope
	identity socketIdentity
	expires  time.Time
}
type socketTicketStore struct {
	mu    sync.Mutex
	items map[[32]byte]socketTicketEntry
	limit int
}

var liveSocketTickets = socketTicketStore{items: make(map[[32]byte]socketTicketEntry), limit: maxPendingSocketTickets}

func (s *socketTicketStore) issue(scope socketScope, identity socketIdentity, now time.Time) (string, error) {
	if !validSocketScope(scope) || identity.Username != scope.Username || identity.Principal == "" || !now.Before(identity.Expires) {
		return "", errors.New("invalid ticket scope")
	}
	var secret [32]byte
	if _, err := rand.Read(secret[:]); err != nil {
		return "", err
	}
	token := base64.RawURLEncoding.EncodeToString(secret[:])
	key := sha256.Sum256([]byte(token))
	s.mu.Lock()
	defer s.mu.Unlock()
	for k, v := range s.items {
		if !now.Before(v.expires) {
			delete(s.items, k)
		}
	}
	// Two overlapping navigation/reconnect requests may share a logical
	// session. One must not invalidate the other's in-flight handshake.
	// Bound pending issuance per principal in addition to the global cap.
	pending := 0
	for _, v := range s.items {
		if v.identity.Principal == identity.Principal {
			pending++
		}
	}
	if pending >= 8 {
		return "", errors.New("too many pending connections")
	}
	if len(s.items) >= s.limit {
		return "", errors.New("too many pending connections")
	}
	expires := now.Add(socketTicketTTL)
	if identity.Expires.Before(expires) {
		expires = identity.Expires
	}
	s.items[key] = socketTicketEntry{scope: scope, identity: identity, expires: expires}
	return token, nil
}
func (s *socketTicketStore) consume(token string, scope socketScope, now time.Time) (socketIdentity, error) {
	if len(token) != 43 {
		return socketIdentity{}, errors.New("invalid ticket")
	}
	key := sha256.Sum256([]byte(token))
	s.mu.Lock()
	defer s.mu.Unlock()
	value, ok := s.items[key]
	if !ok {
		return socketIdentity{}, errors.New("invalid or used ticket")
	}
	if !now.Before(value.expires) || !now.Before(value.identity.Expires) {
		delete(s.items, key)
		return socketIdentity{}, errors.New("expired ticket")
	}
	if value.scope != scope {
		return socketIdentity{}, errors.New("ticket scope mismatch")
	}
	delete(s.items, key)
	return value.identity, nil
}
func IssueSocketTicket(c *fiber.Ctx) error {
	c.Set("Cache-Control", "no-store")
	var req struct {
		socketScope
		GuestToken string `json:"guest_token"`
	}
	if c.BodyParser(&req) != nil || !validSocketScope(req.socketScope) {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid game connection request"})
	}
	token := ""
	auth := c.Get("Authorization")
	if auth != "" {
		if !strings.HasPrefix(auth, "Bearer ") {
			return c.SendStatus(401)
		}
		token = strings.TrimPrefix(auth, "Bearer ")
	}
	identity, err := resolveIdentity(token, req.GuestToken, req.Username)
	if err != nil {
		return c.Status(401).JSON(fiber.Map{"error": "Your game session expired. Return to the lobby or sign in again."})
	}
	ticket, err := liveSocketTickets.issue(req.socketScope, identity, time.Now())
	if err != nil {
		return c.Status(503).JSON(fiber.Map{"error": "Too many pending connections; try again shortly."})
	}
	return c.JSON(fiber.Map{"ticket": ticket, "expires_in": int(socketTicketTTL.Seconds())})
}
