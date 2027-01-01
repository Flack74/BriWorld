package handlers

import (
	"briworld/internal/database"
	"briworld/internal/mailer"
	"briworld/internal/models"
	"briworld/internal/services"
	"briworld/internal/utils"
	"context"
	"errors"
	"github.com/google/uuid"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
)

type RegisterRequest struct {
	Username string `json:"username"`
	Email    string `json:"email"`
	Password string `json:"password"`
}

type LoginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

type AuthResponse struct {
	AccessToken string               `json:"access_token"`
	ExpiresIn   int                  `json:"expires_in"`
	User        *models.UserResponse `json:"user"`
}

type AuthHandlerGorm struct {
	authService *services.AuthServiceGorm
	jwtSecret   string
	jwtExpiry   int
	mailer      *mailer.Mailer
}

func NewAuthHandlerGorm(authService *services.AuthServiceGorm, jwtSecret string, jwtExpiry int, m *mailer.Mailer) *AuthHandlerGorm {
	return &AuthHandlerGorm{
		authService: authService,
		jwtSecret:   jwtSecret,
		jwtExpiry:   jwtExpiry,
		mailer:      m,
	}
}

func (h *AuthHandlerGorm) Register(c *fiber.Ctx) error {
	ctx, cancel := context.WithTimeout(c.Context(), 5*time.Second)
	defer cancel()

	var req RegisterRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid request"})
	}

	req.Username = strings.TrimSpace(req.Username)
	req.Email = strings.TrimSpace(req.Email)

	if !validAccountUsername(req.Username) {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid username"})
	}
	if len(req.Email) > 255 || !utils.ValidateEmail(req.Email) {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid email address"})
	}

	if len(req.Password) > 72 || !utils.ValidatePasswordStrength(req.Password) {
		return c.Status(400).JSON(fiber.Map{"error": "Password must be 8–72 bytes with uppercase, digit, and special char"})
	}

	passwordHash, err := utils.HashPassword(req.Password)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "Failed to process password"})
	}

	user, err := h.authService.RegisterUser(ctx, req.Username, req.Email, passwordHash)
	if err != nil {
		if errors.Is(err, database.ErrIdentityTaken) {
			return c.Status(409).JSON(fiber.Map{"error": "Username or email already in use"})
		}
		return c.Status(503).JSON(fiber.Map{"error": "Registration temporarily unavailable"})
	}

	if h.mailer.Enabled() {
		go h.mailer.SendWelcome(user.Email, user.Username)
	}

	// Generate JWT token - handle errors properly
	token, err := utils.GenerateJWT(user.ID.String(), user.Username, user.Email, h.jwtSecret, h.jwtExpiry, user.SessionID)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "Failed to generate authentication token"})
	}

	return c.Status(201).JSON(AuthResponse{
		AccessToken: token,
		ExpiresIn:   h.jwtExpiry,
		User: &models.UserResponse{
			ID:          user.ID,
			Username:    user.Username,
			Email:       user.Email,
			TotalPoints: user.TotalPoints,
			TotalGames:  user.TotalGames,
			WinStreak:   user.WinStreak,
		},
	})
}

func (h *AuthHandlerGorm) Login(c *fiber.Ctx) error {
	ctx, cancel := context.WithTimeout(c.Context(), 5*time.Second)
	defer cancel()

	var req LoginRequest
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid request"})
	}

	req.Email = strings.TrimSpace(req.Email)
	if len(req.Email) > 255 || len(req.Password) > 72 {
		return c.Status(401).JSON(fiber.Map{"error": "Invalid credentials"})
	}

	user, err := h.authService.LoginUser(ctx, req.Email, req.Password)
	if err != nil || !user.IsActive {
		return c.Status(401).JSON(fiber.Map{"error": "Invalid credentials"})
	}

	// Generate JWT token - handle errors properly
	token, err := utils.GenerateJWT(user.ID.String(), user.Username, user.Email, h.jwtSecret, h.jwtExpiry, user.SessionID)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "Failed to generate authentication token"})
	}

	return c.JSON(AuthResponse{
		AccessToken: token,
		ExpiresIn:   h.jwtExpiry,
		User: &models.UserResponse{
			ID:          user.ID,
			Username:    user.Username,
			Email:       user.Email,
			TotalPoints: user.TotalPoints,
			TotalGames:  user.TotalGames,
			WinStreak:   user.WinStreak,
		},
	})
}

func (h *AuthHandlerGorm) RefreshToken(c *fiber.Ctx) error {
	var req struct {
		AccessToken string `json:"access_token"`
	}
	if err := c.BodyParser(&req); err != nil {
		return c.Status(400).JSON(fiber.Map{"error": "Invalid request"})
	}

	claims, err := utils.ValidateJWT(req.AccessToken, h.jwtSecret)
	if err != nil {
		return c.Status(401).JSON(fiber.Map{"error": "Invalid token"})
	}

	// Generate new JWT token - handle errors properly
	id, err := uuid.Parse(claims.UserID)
	if err != nil || id == uuid.Nil || claims.Email == "" {
		return c.SendStatus(401)
	}
	user, err := h.authService.GetUserByID(c.Context(), id)
	if err != nil || !user.IsActive || !strings.EqualFold(user.Email, claims.Email) || !utils.AccountSessionMatches(claims, user.SessionID) {
		return c.SendStatus(401)
	}
	newToken, err := utils.GenerateJWT(user.ID.String(), user.Username, user.Email, h.jwtSecret, h.jwtExpiry, user.SessionID)
	if err != nil {
		return c.Status(500).JSON(fiber.Map{"error": "Failed to generate new token"})
	}

	return c.Status(200).JSON(fiber.Map{
		"access_token": newToken,
		"expires_in":   h.jwtExpiry,
	})
}
