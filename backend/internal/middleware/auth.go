package middleware

import (
	"briworld/internal/database"
	"briworld/internal/models"
	"briworld/internal/utils"
	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"strings"
)

func AuthMiddleware(secret string) fiber.Handler {
	return func(c *fiber.Ctx) error {
		reject := func() error { return c.Status(401).JSON(fiber.Map{"error": "Invalid or expired account token"}) }
		parts := strings.Fields(c.Get("Authorization"))
		if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
			return reject()
		}
		claims, err := utils.ValidateJWT(parts[1], secret)
		if err != nil || claims.Email == "" {
			return reject()
		}
		id, err := uuid.Parse(claims.UserID)
		if err != nil || id == uuid.Nil {
			return reject()
		}
		db := database.GetDB()
		if db == nil {
			return c.SendStatus(503)
		}
		var user models.User
		if db.DB.Select("id", "username", "email", "is_active", "session_id").Where("id = ? AND is_active = ?", id, true).First(&user).Error != nil || !user.IsActive || !strings.EqualFold(user.Email, claims.Email) || !utils.AccountSessionMatches(claims, user.SessionID) {
			return reject()
		}
		c.Locals("user_id", user.ID)
		c.Locals("username", user.Username)
		c.Locals("email", user.Email)
		return c.Next()
	}
}
