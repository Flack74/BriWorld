package http

import (
	"briworld/internal/config"
	"briworld/internal/database"
	"briworld/internal/handlers"
	"briworld/internal/mailer"
	"briworld/internal/middleware"
	"briworld/internal/services"
	"briworld/internal/ws"
	"fmt"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/gofiber/fiber/v2/middleware/limiter"
	"github.com/gofiber/websocket/v2"
)

func SetupRoutes(app *fiber.App, gormDB *database.GormDB, cfg *config.Config, m *mailer.Mailer) {
	authService := services.NewAuthServiceGorm(gormDB)
	authHandler := handlers.NewAuthHandlerGorm(authService, cfg.JWT.Secret, cfg.JWT.Expiry, m)
	passwordResetHandler := handlers.NewPasswordResetHandler(m)

	// Root endpoint
	app.Get("/", func(c *fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"service": "BriWorld API",
			"version": "v2",
			"status":  "running",
		})
	})

	// Serve frontend static files
	app.Static("/", "./web-dist", fiber.Static{
		Compress:      true,
		Browse:        false,
		Index:         "index.html",
		CacheDuration: 24 * time.Hour,
	})

	// Static files (game data only)
	app.Static("/static", "./static")
	app.Static("/Music", "./Music")
	app.Use("/uploads", func(c *fiber.Ctx) error { c.Set("X-Content-Type-Options", "nosniff"); return c.Next() })
	app.Static("/uploads", "./uploads")

	app.Get("/api/v2/rooms", handlers.GetPublicRooms)
	app.Post("/api/v2/rooms", limiter.New(limiter.Config{Max: 20, Expiration: time.Minute}), handlers.CreateRoom)

	api := app.Group("/api/v2")
	handlers.RegisterFriendRoutes(api, gormDB.DB, cfg.JWT.Secret)

	api.Get("/health", func(c *fiber.Ctx) error {
		return c.JSON(fiber.Map{
			"status":  "ok",
			"env":     cfg.Env,
			"version": "v2",
		})
	})

	auth := api.Group("/auth")
	auth.Use(limiter.New(limiter.Config{
		Max:        10,
		Expiration: 1 * time.Minute,
	}))
	auth.Post("/register", authHandler.Register)
	auth.Post("/login", authHandler.Login)
	auth.Post("/refresh", authHandler.RefreshToken)
	auth.Post("/forgot-password", passwordResetHandler.RequestPasswordReset)
	auth.Post("/reset-password", passwordResetHandler.ResetPassword)

	// Profile routes (protected)
	profileHandler := handlers.NewProfileHandler(gormDB)
	avatarHandler := handlers.NewAvatarHandler(gormDB)
	rankingHandler := handlers.NewRankingHandler(gormDB.DB, cfg.JWT.Secret)

	profile := api.Group("/user")
	profile.Use(middleware.AuthMiddleware(cfg.JWT.Secret))
	uploadLimit := limiter.New(limiter.Config{Max: 5, Expiration: time.Minute, KeyGenerator: func(c *fiber.Ctx) string { return fmt.Sprint(c.Locals("user_id")) }})
	profile.Get("/profile", profileHandler.GetProfile)
	profile.Put("/profile", profileHandler.UpdateProfile)
	profile.Put("/profile/customization", profileHandler.SaveCustomization)
	profile.Post("/avatar", uploadLimit, avatarHandler.UploadAvatar)
	profile.Delete("/avatar", avatarHandler.DeleteAvatar)
	profile.Post("/banner", uploadLimit, avatarHandler.UploadBanner)
	profile.Delete("/banner", avatarHandler.DeleteBanner)
	profile.Post("/avatar-decoration", uploadLimit, avatarHandler.UploadAvatarDecoration)
	profile.Delete("/avatar-decoration", avatarHandler.DeleteAvatarDecoration)
	profile.Get("/profile-assets", avatarHandler.ListProfileAssets)
	profile.Post("/profile-assets", uploadLimit, avatarHandler.UploadProfileAsset)
	profile.Delete("/profile-assets/:assetId", avatarHandler.DeleteProfileAsset)

	// Meta system routes
	api.Get("/daily-challenge", handlers.GetDailyChallenge)
	api.Post("/daily-challenge/complete", middleware.AuthMiddleware(cfg.JWT.Secret), handlers.CompleteChallenge)
	api.Get("/rank", middleware.AuthMiddleware(cfg.JWT.Secret), handlers.GetUserRank)
	api.Get("/mastery", middleware.AuthMiddleware(cfg.JWT.Secret), handlers.GetUserMastery)
	api.Get("/achievements", middleware.AuthMiddleware(cfg.JWT.Secret), handlers.GetUserAchievements)

	// Ranking routes
	api.Get("/leaderboard", rankingHandler.GetLeaderboard)
	api.Get("/user/rank", middleware.AuthMiddleware(cfg.JWT.Secret), rankingHandler.GetUserRank)
	api.Get("/season", rankingHandler.GetActiveSeason)

	// Exact allowed browser origins and bounded guest-session issuance.
	allowed := config.AllowedOrigins(cfg.Env)
	originGuard := func(c *fiber.Ctx) error {
		origin := c.Get("Origin")
		for _, candidate := range allowed {
			if origin != "" && candidate == origin {
				return c.Next()
			}
		}
		return c.SendStatus(403)
	}
	api.Get("/ws/flag/:room/:round", limiter.New(limiter.Config{Max: 120, Expiration: time.Minute}), ws.ServeRoundFlag)
	api.Post("/ws/guest-session", originGuard, limiter.New(limiter.Config{Max: 20, Expiration: time.Minute}), ws.IssueGuestSession)
	api.Post("/ws/ticket", originGuard, limiter.New(limiter.Config{Max: 40, Expiration: time.Minute}), ws.IssueSocketTicket)
	app.Use("/ws", originGuard, limiter.New(limiter.Config{Max: 60, Expiration: time.Minute}), ws.UpgradeWebSocket)
	app.Get("/ws", websocket.New(ws.HandleWebSocket))
}
