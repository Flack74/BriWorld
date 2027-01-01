package handlers

import (
	"briworld/internal/database"
	"briworld/internal/mailer"
	"briworld/internal/models"
	"briworld/internal/utils"
	"briworld/internal/ws"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"github.com/google/uuid"
	"gorm.io/gorm/clause"
	"gorm.io/gorm/logger"
	"log"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type recoveryMailer interface {
	Enabled() bool
	SendPasswordReset(to, username, resetURL string) error
}

type PasswordResetHandler struct {
	// Bound in-flight recovery tasks, including provider requests that may be slow or unreachable.
	slots  chan struct{}
	mailer recoveryMailer
}

func NewPasswordResetHandler(sender recoveryMailer) *PasswordResetHandler {
	return &PasswordResetHandler{slots: make(chan struct{}, 4), mailer: sender}
}

func recoveryDigest(token string) (string, bool) {
	if len(token) != 64 {
		return "", false
	}
	if _, err := hex.DecodeString(token); err != nil {
		return "", false
	}
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:]), true
}

func recoveryFrontendURL() string {
	const defaultURL = "https://bri-world.vercel.app"
	raw := strings.TrimSpace(os.Getenv("FRONTEND_URL"))
	if raw == "" {
		return defaultURL
	}
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" || u.User != nil || u.RawQuery != "" || u.Fragment != "" || (u.Path != "" && u.Path != "/") {
		return defaultURL
	}
	if u.Scheme != "https" {
		if os.Getenv("ENV") != "development" || u.Scheme != "http" || (u.Hostname() != "localhost" && u.Hostname() != "127.0.0.1") {
			return defaultURL
		}
	}
	return strings.TrimRight(raw, "/")
}

func (h *PasswordResetHandler) RequestPasswordReset(c *fiber.Ctx) error {
	var req struct {
		Email string `json:"email"`
	}
	if c.BodyParser(&req) != nil {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid request"})
	}
	// This is a global configuration state, identical for all addresses.
	// Don't imply that a request was accepted while email is disabled.
	if h.mailer == nil || !h.mailer.Enabled() {
		return c.Status(503).JSON(fiber.Map{"error": "Password recovery temporarily unavailable"})
	}
	email := strings.TrimSpace(req.Email)
	response := fiber.Map{"message": "If the email exists, a reset link has been sent"}
	// Same status/body and non-blocking path regardless of account existence or provider delivery outcome.
	if len(email) > 255 || !utils.ValidateEmail(email) {
		return c.JSON(response)
	}
	select {
	case h.slots <- struct{}{}:
		go func(email string) {
			defer func() { <-h.slots }()
			if db := database.GetDB(); db != nil {
				issuePasswordReset(db.DB, h.mailer, email)
			}
		}(strings.Clone(email))
	default:
		// Existing route limiter also limits requests by IP. Never expose account status.
	}
	return c.JSON(response)
}

func issuePasswordReset(db *gorm.DB, sender recoveryMailer, email string) {
	if db == nil || sender == nil || !sender.Enabled() {
		return
	}
	// GORM may include SQL parameters in error logs. Suppress recovery
	// queries specifically so addresses and token digests aren't logged.
	db = db.Session(&gorm.Session{Logger: logger.Default.LogMode(logger.Silent)})
	user, err := database.FindAccountByEmail(db, email)
	if err != nil || !user.IsActive {
		return
	}
	if !utils.ValidateEmail(user.Email) {
		return
	}
	token, err := utils.GenerateResetToken()
	if err != nil {
		return
	}
	digest, _ := recoveryDigest(token)
	now := time.Now()
	// No frequent re-issuance (prevents email flooding and immediately invalidating a
	// previous link); a fresh eligible request replaces any older token.
	result := db.Model(&models.User{}).Where("id = ? AND is_active = ? AND (reset_token_expiry IS NULL OR reset_token_expiry <= ? OR reset_token IS NULL OR reset_token = '')", user.ID, true, now.Add(55*time.Minute)).Updates(map[string]any{"reset_token": digest, "reset_token_expiry": now.Add(time.Hour)})
	if result.Error != nil || result.RowsAffected != 1 {
		return
	}
	link := recoveryFrontendURL() + "/reset-password?token=" + url.QueryEscape(token)
	if err := sender.SendPasswordReset(user.Email, user.Username, link); err != nil {
		// Never log addresses, links, tokens, credentials or provider response bodies.
		if errors.Is(err, mailer.ErrDeliveryUncertain) {
			log.Print("Password recovery email delivery uncertain; token retained for cooldown")
			return
		}
		var rejected *mailer.RejectedError
		if errors.As(err, &rejected) {
			log.Printf("Password recovery email rejected by Brevo (HTTP %d)", rejected.StatusCode)
		} else {
			log.Print("Password recovery email delivery failed")
		}
		// A definite rejection permits retry without clearing a newer token.
		db.Model(&models.User{}).Where("id = ? AND reset_token = ?", user.ID, digest).Updates(map[string]any{"reset_token": "", "reset_token_expiry": nil})
	}
}

// consumePasswordReset atomically changes only password and recovery fields. A
// competing request can never consume the same digest a second time.
func consumePasswordReset(db *gorm.DB, digest, passwordHash string, now time.Time) (uuid.UUID, error) {
	var user models.User
	result := db.Model(&user).Clauses(clause.Returning{Columns: []clause.Column{{Name: "id"}}}).Where("reset_token = ? AND reset_token_expiry > ? AND is_active = ?", digest, now, true).Updates(map[string]any{"password_hash": passwordHash, "reset_token": "", "reset_token_expiry": nil, "session_id": "reset:" + uuid.NewString()})
	if result.Error != nil || result.RowsAffected != 1 {
		return uuid.Nil, result.Error
	}
	return user.ID, nil
}

func (h *PasswordResetHandler) ResetPassword(c *fiber.Ctx) error {
	var req struct {
		Token    string `json:"token"`
		Password string `json:"password"`
	}
	if c.BodyParser(&req) != nil {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid request"})
	}
	digest, ok := recoveryDigest(req.Token)
	if !ok {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid or expired token"})
	}
	if len(req.Password) > 72 || !utils.ValidatePasswordStrength(req.Password) {
		return c.Status(400).JSON(fiber.Map{"error": "Password must be 8–72 bytes, with an uppercase letter, digit and special character"})
	}
	db := database.GetDB()
	if db == nil {
		return c.Status(503).JSON(fiber.Map{"error": "Recovery unavailable"})
	}
	// Do not spend bcrypt work for a token that does not exist. Legacy plaintext
	// reset links do not match the digest and are intentionally invalidated.
	var count int64
	recoveryDB := db.DB.Session(&gorm.Session{Logger: logger.Default.LogMode(logger.Silent)})
	if recoveryDB.Model(&models.User{}).Where("reset_token = ? AND reset_token_expiry > ? AND is_active = ?", digest, time.Now(), true).Count(&count).Error != nil || count != 1 {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid or expired token"})
	}
	hashed, err := utils.HashPassword(req.Password)
	if err != nil {
		return c.Status(503).JSON(fiber.Map{"error": "Recovery unavailable"})
	}
	used, err := consumePasswordReset(recoveryDB, digest, hashed, time.Now())
	if err != nil {
		return c.Status(503).JSON(fiber.Map{"error": "Recovery unavailable"})
	}
	if used == uuid.Nil {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid or expired token"})
	}
	ws.GlobalHub.RevokeAccountConnections(used.String())
	return c.JSON(fiber.Map{"message": "Password reset successful"})
}
