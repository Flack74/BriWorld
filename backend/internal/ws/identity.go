package ws

import (
	"briworld/internal/config"
	"briworld/internal/database"
	"briworld/internal/models"
	"briworld/internal/utils"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

func guestKey(secret string) string {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte("briworld-guest-v1"))
	return hex.EncodeToString(mac.Sum(nil))
}
func validName(name string) bool {
	if name == "" || name != strings.TrimSpace(name) || utf8.RuneCountInString(name) > 32 {
		return false
	}
	for _, r := range name {
		if unicode.IsControl(r) || r == '\u202e' || r == '\u202d' {
			return false
		}
	}
	return true
}
func IssueGuestSession(c *fiber.Ctx) error {
	var req struct {
		Username string `json:"username"`
	}
	if c.BodyParser(&req) != nil || !validName(req.Username) {
		return c.Status(400).JSON(fiber.Map{"error": "Enter a valid display name (1–32 characters)"})
	}
	db := database.GetDB()
	if db == nil {
		return c.SendStatus(503)
	}
	var count int64
	if err := db.DB.Model(&models.User{}).Where("LOWER(username) = LOWER(?)", req.Username).Count(&count).Error; err != nil {
		return c.SendStatus(503)
	}
	if count > 0 {
		return c.Status(409).JSON(fiber.Map{"error": "That username belongs to a registered account"})
	}
	token, err := utils.GenerateJWT(uuid.NewString(), req.Username, "", guestKey(config.Load().JWT.Secret), 24*60*60)
	if err != nil {
		return c.SendStatus(500)
	}
	return c.JSON(fiber.Map{"token": token, "expires_in": 24 * 60 * 60})
}

type socketIdentity struct {
	Principal, UserID, Username, Avatar, Banner string
	Expires                                     time.Time
}

func validateGuestIdentity(token, username, secret string) (socketIdentity, error) {
	claims, err := utils.ValidateJWT(token, guestKey(secret))
	if err != nil || claims.Username != username || !validName(username) {
		return socketIdentity{}, errors.New("invalid guest session")
	}
	if _, err = uuid.Parse(claims.UserID); err != nil {
		return socketIdentity{}, errors.New("invalid guest session")
	}
	return socketIdentity{Principal: "guest:" + claims.UserID, Username: claims.Username, Expires: claims.ExpiresAt.Time}, nil
}
func resolveIdentity(token, guestToken, username string) (socketIdentity, error) {
	secret := config.Load().JWT.Secret
	if token == "" {
		return validateGuestIdentity(guestToken, username, secret)
	}
	claims, err := utils.ValidateJWT(token, secret)
	if err != nil {
		return socketIdentity{}, errors.New("invalid account token")
	}
	id, err := uuid.Parse(claims.UserID)
	if err != nil {
		return socketIdentity{}, errors.New("invalid account")
	}
	db := database.GetDB()
	if db == nil {
		return socketIdentity{}, errors.New("account unavailable")
	}
	var user models.User
	if db.DB.Select("id", "username", "avatar_url", "banner_url", "is_active", "session_id", "email").Where("id = ?", id).First(&user).Error != nil || !user.IsActive || user.Username != username || !strings.EqualFold(user.Email, claims.Email) || !utils.AccountSessionMatches(claims, user.SessionID) {
		return socketIdentity{}, errors.New("account unavailable or username changed")
	}
	return socketIdentity{Principal: "user:" + id.String(), UserID: id.String(), Username: user.Username, Avatar: utils.SafeProfileImageURL(user.AvatarURL), Banner: utils.SafeProfileImageURL(user.BannerURL), Expires: claims.ExpiresAt.Time}, nil
}
