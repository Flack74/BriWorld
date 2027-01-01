package handlers

import (
	"briworld/internal/database"
	"briworld/internal/models"
	"briworld/internal/services"
	"briworld/internal/utils"
	"context"
	"errors"
	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"
)

func TestRecoveryAndLeaderboardPostgres(t *testing.T) {
	dsn := os.Getenv("BRIWORLD_TEST_POSTGRES")
	if dsn == "" {
		t.Skip("local PostgreSQL fixture not configured")
	}
	if !strings.Contains(dsn, "host=127.0.0.1") {
		t.Fatal("fixture must be local")
	}
	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		t.Fatal(err)
	}
	if err = db.AutoMigrate(&models.User{}); err != nil {
		t.Fatal(err)
	}
	token := strings.Repeat("a", 64)
	digest, _ := recoveryDigest(token)
	user := models.User{ID: uuid.New(), Username: "fixture" + uuid.NewString()[:6], Email: uuid.NewString() + "@example.invalid", PasswordHash: "old", ResetToken: digest, ResetTokenExpiry: time.Now().Add(time.Hour), TotalGames: 1, Rating: 1200}
	if err = db.Create(&user).Error; err != nil {
		t.Fatal(err)
	}
	defer db.Delete(&models.User{}, "id = ?", user.ID)
	before, _ := utils.GenerateJWT(user.ID.String(), user.Username, user.Email, "fixture-key", 60)
	result, err := consumePasswordReset(db, digest, "new", time.Now())
	if err != nil || result != user.ID {
		t.Fatalf("could not consume fixture: %s %v", result, err)
	}
	var updated models.User
	if err = db.First(&updated, "id = ?", user.ID).Error; err != nil {
		t.Fatal(err)
	}
	claims, _ := utils.ValidateJWT(before, "fixture-key")
	if updated.PasswordHash != "new" || updated.ResetToken != "" || utils.AccountSessionMatches(claims, updated.SessionID) {
		t.Fatal("password reset did not revoke token")
	}
	if second, err := consumePasswordReset(db, digest, "again", time.Now()); err != nil || second != uuid.Nil {
		t.Fatal("reset consumed twice")
	}
	other := models.User{ID: uuid.New(), Username: "fixture" + uuid.NewString()[:6], Email: uuid.NewString() + "@example.invalid", PasswordHash: "fixture", TotalGames: 1, Rating: 1200, TotalPoints: 10}
	if err = db.Create(&other).Error; err != nil {
		t.Fatal(err)
	}
	defer db.Delete(&models.User{}, "id = ?", other.ID)
	pos, err := leaderboardPosition(db, updated)
	if err != nil || pos < 2 {
		t.Fatalf("rank tie ordering incorrect: %d %v", pos, err)
	}
}

func TestRenameAndRegistrationShareIdentityLockPostgres(t *testing.T) {
	dsn := os.Getenv("BRIWORLD_TEST_POSTGRES")
	if dsn == "" {
		t.Skip("local PostgreSQL fixture not configured")
	}
	if !strings.Contains(dsn, "host=127.0.0.1") {
		t.Fatal("fixture must be local")
	}
	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		t.Fatal(err)
	}
	if err = db.AutoMigrate(&models.User{}); err != nil {
		t.Fatal(err)
	}
	prefix := "rename" + uuid.NewString()[:8]
	target := prefix + "target"
	existing := models.User{Username: prefix + "old", Email: prefix + "@example.invalid", PasswordHash: "fixture"}
	if err = db.Create(&existing).Error; err != nil {
		t.Fatal(err)
	}
	defer db.Where("LOWER(username) LIKE ?", prefix+"%").Delete(&models.User{})
	gdb := &database.GormDB{DB: db}
	svc := services.NewAuthServiceGorm(gdb)
	app := fiber.New()
	app.Put("/profile", func(c *fiber.Ctx) error {
		c.Locals("user_id", existing.ID)
		return NewProfileHandler(gdb).UpdateProfile(c)
	})
	start := make(chan struct{})
	registered := make(chan error, 1)
	go func() {
		<-start
		_, err := svc.RegisterUser(context.Background(), strings.ToUpper(target), prefix+"new@example.invalid", "fixture")
		registered <- err
	}()
	close(start)
	req := httptest.NewRequest("PUT", "/profile", strings.NewReader(`{"username":"`+target+`"}`))
	req.Header.Set("Content-Type", "application/json")
	res, err := app.Test(req, 10000)
	if err != nil {
		t.Fatal(err)
	}
	res.Body.Close()
	registerErr := <-registered
	var count int64
	if err = db.Model(&models.User{}).Where("LOWER(username) = LOWER(?)", target).Count(&count).Error; err != nil {
		t.Fatal(err)
	}
	if count != 1 || !((res.StatusCode == 200 && errors.Is(registerErr, database.ErrIdentityTaken)) || (res.StatusCode == 409 && registerErr == nil)) {
		t.Fatalf("rename and registration both succeeded or failed: count=%d rename=%d register=%v", count, res.StatusCode, registerErr)
	}
}
