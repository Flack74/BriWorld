package handlers

import (
	"briworld/internal/database"
	"briworld/internal/models"
	"briworld/internal/utils"
	"briworld/internal/ws"
	"crypto/sha256"
	"encoding/hex"
	"github.com/google/uuid"
	"gorm.io/gorm/clause"
	"log"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"gorm.io/gorm"
)

type PasswordResetHandler struct {
	// Bound in-flight recovery tasks, including SMTP that may be slow or unreachable.
	slots chan struct{}
}

func NewPasswordResetHandler() *PasswordResetHandler {
	return &PasswordResetHandler{slots: make(chan struct{}, 4)}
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
	email := strings.TrimSpace(req.Email)
	response := fiber.Map{"message": "If the email exists, a reset link has been sent"}
	// Same status/body and non-blocking path regardless of account existence or SMTP status.
	if len(email) > 255 || !utils.ValidateEmail(email) {
		return c.JSON(response)
	}
	select {
	case h.slots <- struct{}{}:
		go func(email string) {
			defer func() { <-h.slots }()
			issuePasswordReset(email)
		}(strings.Clone(email))
	default:
		// Existing route limiter also limits requests by IP. Never expose account status.
	}
	return c.JSON(response)
}

func issuePasswordReset(email string) {
	db := database.GetDB()
	if db == nil {
		return
	}
	var user models.User
	if db.DB.Select("id", "email", "username").Where("LOWER(email) = LOWER(?) AND is_active = ?", email, true).First(&user).Error != nil {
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
	result := db.DB.Model(&models.User{}).Where("id = ? AND is_active = ? AND (reset_token_expiry IS NULL OR reset_token_expiry <= ? OR reset_token IS NULL OR reset_token = '')", user.ID, true, now.Add(55*time.Minute)).Updates(map[string]any{"reset_token": digest, "reset_token_expiry": now.Add(time.Hour)})
	if result.Error != nil || result.RowsAffected != 1 {
		return
	}
	link := recoveryFrontendURL() + "/reset-password?token=" + url.QueryEscape(token)
	if err := utils.SendPasswordResetEmail(user.Email, user.Username, link); err != nil {
		// Do not log addresses, links, tokens, credentials or SMTP response text.
		log.Print("Password recovery email delivery failed")
		// If this specific send failed, permit retry without clearing a newer token.
		db.DB.Model(&models.User{}).Where("id = ? AND reset_token = ?", user.ID, digest).Updates(map[string]any{"reset_token": "", "reset_token_expiry": nil})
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
	if db.DB.Model(&models.User{}).Where("reset_token = ? AND reset_token_expiry > ? AND is_active = ?", digest, time.Now(), true).Count(&count).Error != nil || count != 1 {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid or expired token"})
	}
	hashed, err := utils.HashPassword(req.Password)
	if err != nil {
		return c.Status(503).JSON(fiber.Map{"error": "Recovery unavailable"})
	}
	used, err := consumePasswordReset(db.DB, digest, hashed, time.Now())
	if err != nil {
		return c.Status(503).JSON(fiber.Map{"error": "Recovery unavailable"})
	}
	if used == uuid.Nil {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid or expired token"})
	}
	ws.GlobalHub.RevokeAccountConnections(used.String())
	return c.JSON(fiber.Map{"message": "Password reset successful"})
}
