package handlers

import (
	"briworld/internal/database"
	"briworld/internal/models"
	"briworld/internal/utils"
	"encoding/json"
	"errors"
	"gorm.io/gorm"
	"log"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
)

type ProfileHandler struct {
	db *database.GormDB
}

func NewProfileHandler(db *database.GormDB) *ProfileHandler {
	return &ProfileHandler{db: db}
}

// GetProfile returns the current user's profile
func (h *ProfileHandler) GetProfile(c *fiber.Ctx) error {
	userIDVal := c.Locals("user_id")
	if userIDVal == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "Unauthorized",
		})
	}
	userID, ok := userIDVal.(uuid.UUID)
	if !ok {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid user ID format",
		})
	}

	var user models.User
	if err := h.db.DB.First(&user, "id = ?", userID).Error; err != nil {
		return c.Status(fiber.StatusNotFound).JSON(fiber.Map{
			"error": "User not found",
		})
	}

	// Legacy arbitrary URL layers are not returned to renderers.
	decorations := []models.ProfileDecoration{}
	layout, _ := cleanBannerLayout(user.ProfileCustomizationJSON)
	if !validPreset(user.AvatarDecorationPreset) {
		user.AvatarDecorationPreset = ""
	}
	user.AvatarURL = safeProfileImageURL(user.AvatarURL)
	user.BannerURL = safeProfileImageURL(user.BannerURL)
	user.AvatarDecorationURL = safeProfileImageURL(user.AvatarDecorationURL)
	if user.BannerType == "lottie" {
		user.BannerURL = ""
		user.BannerType = "image"
	}

	return c.JSON(fiber.Map{
		"id":                         user.ID,
		"username":                   user.Username,
		"email":                      user.Email,
		"avatar_url":                 user.AvatarURL,
		"avatar_type":                user.AvatarType,
		"banner_url":                 user.BannerURL,
		"banner_type":                user.BannerType,
		"avatar_decoration_preset":   user.AvatarDecorationPreset,
		"avatar_decoration_url":      user.AvatarDecorationURL,
		"profile_customization_json": layout,
		"decorations":                decorations,
		"total_points":               user.TotalPoints,
		"total_games":                user.TotalGames,
		"total_wins":                 user.TotalWins,
		"win_streak":                 user.WinStreak,
		"longest_win_streak":         user.LongestWinStreak,
		"countries_mastered":         user.CountriesMastered,
		"favorite_color":             user.FavoriteColor,
		"rating":                     user.Rating,
		"rank":                       user.Rank,
		"rank_tier":                  user.RankTier,
		"placement_matches":          user.PlacementMatches,
		"is_placement_complete":      user.IsPlacementComplete,
		"created_at":                 user.CreatedAt,
	})
}

// UpdateProfile updates the user's profile information
func (h *ProfileHandler) UpdateProfile(c *fiber.Ctx) error {
	userIDVal := c.Locals("user_id")
	if userIDVal == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "Unauthorized",
		})
	}
	userID, ok := userIDVal.(uuid.UUID)
	if !ok {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid user ID format",
		})
	}

	var req struct {
		Username                 *string `json:"username"`
		AvatarDecorationPreset   *string `json:"avatar_decoration_preset"`
		ProfileCustomizationJSON *string `json:"profile_customization_json"`
	}

	if err := c.BodyParser(&req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid request body",
		})
	}

	updates := map[string]interface{}{}

	if req.Username != nil {
		if !validAccountUsername(*req.Username) {
			return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
				"error": "Username must be between 3 and 32 characters",
			})
		}

		updates["username"] = *req.Username
	}

	if req.AvatarDecorationPreset != nil {
		if !validPreset(*req.AvatarDecorationPreset) {
			return c.Status(400).JSON(fiber.Map{"error": "Unknown decoration preset"})
		}
		updates["avatar_decoration_preset"] = *req.AvatarDecorationPreset
		updates["avatar_decoration_url"] = ""
	}

	if req.ProfileCustomizationJSON != nil {
		clean, err := cleanBannerLayout(*req.ProfileCustomizationJSON)
		if err != nil {
			return c.Status(400).JSON(fiber.Map{"error": "Invalid banner layout"})
		}
		updates["profile_customization_json"] = clean
	}

	if len(updates) == 0 {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "No profile updates provided",
		})
	}

	if err := h.db.DB.Transaction(func(tx *gorm.DB) error {
		if req.Username != nil {
			if err := database.LockAccountIdentity(tx, "username", *req.Username); err != nil {
				return err
			}
			var count int64
			if err := tx.Model(&models.User{}).Where("LOWER(username) = LOWER(?) AND id != ?", *req.Username, userID).Count(&count).Error; err != nil {
				return err
			}
			if count > 0 {
				return database.ErrIdentityTaken
			}
		}
		return tx.Model(&models.User{}).Where("id = ?", userID).Updates(updates).Error
	}); err != nil {
		if errors.Is(err, database.ErrIdentityTaken) {
			return c.Status(409).JSON(fiber.Map{"error": "Username already taken"})
		}
		log.Printf("Error updating profile: %v", err)
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to update profile",
		})
	}

	usernameResponse := ""
	if req.Username != nil {
		usernameResponse = *req.Username
	}
	decorationResponse := ""
	if req.AvatarDecorationPreset != nil {
		decorationResponse = *req.AvatarDecorationPreset
	}
	customizationResponse := ""
	if req.ProfileCustomizationJSON != nil {
		customizationResponse = *req.ProfileCustomizationJSON
	}

	return c.JSON(fiber.Map{
		"message":                    "Profile updated successfully",
		"username":                   usernameResponse,
		"avatar_decoration_preset":   decorationResponse,
		"profile_customization_json": customizationResponse,
	})
}

// Advanced third-party layer composition is disabled until genuine owned assets
// and safe renderers are available. Existing records are preserved, never trusted.
func (h *ProfileHandler) SaveCustomization(c *fiber.Ctx) error {
	return c.Status(403).JSON(fiber.Map{"error": "Advanced decoration composition is unavailable"})
}

func cleanBannerLayout(raw string) (string, error) {
	if len(raw) > 2048 {
		return "", fiber.ErrBadRequest
	}
	if raw == "" {
		return "", nil
	}
	var layout struct {
		BannerMedia *struct {
			Scale   *float64 `json:"scale,omitempty"`
			OffsetX *float64 `json:"offset_x,omitempty"`
			OffsetY *float64 `json:"offset_y,omitempty"`
		} `json:"banner_media,omitempty"`
	}
	decoder := json.NewDecoder(strings.NewReader(raw))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&layout); err != nil {
		return "", err
	}
	if !json.Valid([]byte(raw)) {
		return "", fiber.ErrBadRequest
	}
	if layout.BannerMedia != nil {
		m := layout.BannerMedia
		if (m.Scale != nil && (*m.Scale < 0.3 || *m.Scale > 5)) || (m.OffsetX != nil && (*m.OffsetX < -240 || *m.OffsetX > 240)) || (m.OffsetY != nil && (*m.OffsetY < -180 || *m.OffsetY > 180)) {
			return "", fiber.ErrBadRequest
		}
	}
	b, err := json.Marshal(layout)
	return string(b), err
}

// Old advanced/raw assets may exist. Only the service's stored image URL forms
// are returned; arbitrary external or executable content is never rendered.
func safeProfileImageURL(raw string) string { return utils.SafeProfileImageURL(raw) }

func validPreset(id string) bool {
	switch id {
	case "", "rain", "fire", "flowers", "cherry_blossom", "cute", "snow", "butterflies", "strawberries", "mangos", "citrus", "grapes", "watermelon", "cats", "dogs", "pandas", "foxes", "dragons", "anime", "music", "music_notes", "gaming", "fireworks", "autumn_leaves", "mountains", "cake", "dessert", "moon", "sun", "stars", "starry_night", "clouds", "lightning", "hearts", "bubbles", "sakura", "neon_arcade", "ocean", "forest", "planets", "birds":
		return true
	}
	return false
}
func validAccountUsername(name string) bool {
	n := utf8.RuneCountInString(name)
	if n < 3 || n > 32 || strings.TrimSpace(name) != name {
		return false
	}
	for _, r := range name {
		if unicode.IsControl(r) || unicode.Is(unicode.Cf, r) {
			return false
		}
	}
	return true
}

// DeleteAvatar removes the user's avatar
func (h *ProfileHandler) DeleteAvatar(c *fiber.Ctx) error {
	userIDVal := c.Locals("user_id")
	if userIDVal == nil {
		return c.Status(fiber.StatusUnauthorized).JSON(fiber.Map{
			"error": "Unauthorized",
		})
	}
	userID, ok := userIDVal.(uuid.UUID)
	if !ok {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{
			"error": "Invalid user ID format",
		})
	}

	if err := h.db.DB.Model(&models.User{}).Where("id = ?", userID).Update("avatar_url", "").Error; err != nil {
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{
			"error": "Failed to delete avatar",
		})
	}

	return c.JSON(fiber.Map{
		"message": "Avatar deleted successfully",
	})
}
