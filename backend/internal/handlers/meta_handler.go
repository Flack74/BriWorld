package handlers

import (
	"briworld/internal/services"
	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
)

var metaService = services.NewMetaService()

func GetDailyChallenge(c *fiber.Ctx) error {
	challenge, err := metaService.GetTodayChallenge()
	if err != nil || challenge == nil {
		return c.JSON(fiber.Map{"challenge": nil})
	}
	return c.JSON(challenge)
}

// There is no server-issued daily match receipt yet. Client scores are never
// authoritative and may not award progress or rewards.
func CompleteChallenge(c *fiber.Ctx) error {
	return c.Status(403).JSON(fiber.Map{"error": "Daily challenge submissions are unavailable until match results can be verified"})
}

func GetUserRank(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok || userID == uuid.Nil {
		return c.Status(401).JSON(fiber.Map{"error": "Unauthorized"})
	}

	season, err := metaService.GetActiveSeason()
	if err != nil || season == nil {
		// Return default rank if no season
		return c.JSON(fiber.Map{
			"rank":   "BRONZE",
			"points": 0,
			"wins":   0,
			"losses": 0,
		})
	}

	rank, err := metaService.GetUserRank(userID, season.ID)
	if err != nil {
		// Return default rank on error
		return c.JSON(fiber.Map{
			"rank":   "BRONZE",
			"points": 0,
			"wins":   0,
			"losses": 0,
		})
	}

	return c.JSON(rank)
}

func GetUserMastery(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok || userID == uuid.Nil {
		return c.Status(401).JSON(fiber.Map{"error": "Unauthorized"})
	}

	masteries, err := metaService.GetUserMastery(userID)
	if err != nil {
		return c.JSON(fiber.Map{"masteries": []interface{}{}})
	}

	return c.JSON(fiber.Map{"masteries": masteries})
}

func GetUserAchievements(c *fiber.Ctx) error {
	userID, ok := c.Locals("user_id").(uuid.UUID)
	if !ok || userID == uuid.Nil {
		return c.Status(401).JSON(fiber.Map{"error": "Unauthorized"})
	}

	achievements, err := metaService.GetUserAchievements(userID)
	if err != nil {
		return c.JSON(fiber.Map{"achievements": []interface{}{}})
	}

	return c.JSON(fiber.Map{"achievements": achievements})
}
