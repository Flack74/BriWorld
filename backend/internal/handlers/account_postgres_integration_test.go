package handlers

import (
	"briworld/internal/database"
	"briworld/internal/mailer"
	"briworld/internal/models"
	"briworld/internal/services"
	"briworld/internal/utils"
	"context"
	"encoding/json"
	"errors"
	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"io"
	"net/http/httptest"
	"net/url"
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

func TestRecoveryDeliveryPostgres(t *testing.T) {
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
	user := models.User{ID: uuid.New(), Username: "fixture" + uuid.NewString()[:8], Email: uuid.NewString() + "@example.invalid", PasswordHash: "old"}
	if err = db.Create(&user).Error; err != nil {
		t.Fatal(err)
	}
	defer db.Delete(&models.User{}, "id = ?", user.ID)
	t.Setenv("FRONTEND_URL", "https://bri-world.vercel.app")
	sender := &fixtureRecoveryMailer{enabled: true, err: errors.New("definite rejection")}
	issuePasswordReset(db, sender, user.Email)
	var stored models.User
	if err = db.First(&stored, "id = ?", user.ID).Error; err != nil {
		t.Fatal(err)
	}
	if sender.calls != 1 || stored.ResetToken != "" {
		t.Fatal("definite rejection failed to clean up token")
	}
	sender.err = mailer.ErrDeliveryUncertain
	issuePasswordReset(db, sender, user.Email)
	if err = db.First(&stored, "id = ?", user.ID).Error; err != nil {
		t.Fatal(err)
	}
	link, err := url.Parse(sender.link)
	if err != nil || link.Host != "bri-world.vercel.app" || link.Path != "/reset-password" {
		t.Fatal("wrong recovery destination")
	}
	token := link.Query().Get("token")
	digest, ok := recoveryDigest(token)
	if !ok || digest != stored.ResetToken || token == stored.ResetToken || stored.ResetTokenExpiry.Before(time.Now()) || sender.calls != 2 {
		t.Fatal("uncertain send invalidated a possibly delivered link")
	}
	issuePasswordReset(db, sender, user.Email)
	if sender.calls != 2 {
		t.Fatal("recovery cooldown ignored")
	}
	// User may still consume the delivered link despite uncertain provider response.
	result, err := consumePasswordReset(db, digest, "new", time.Now())
	if err != nil || result != user.ID {
		t.Fatal("retained reset token could not be consumed")
	}
	sender.err = nil
	issuePasswordReset(db, sender, user.Email)
	if sender.calls != 3 || sender.to != user.Email || sender.username != user.Username {
		t.Fatal("successful email issuance failed")
	}
	if err = db.First(&stored, "id = ?", user.ID).Error; err != nil {
		t.Fatal(err)
	}
	if stored.ResetToken == "" || stored.PasswordHash != "new" {
		t.Fatal("new reset request damaged account password")
	}
	issuePasswordReset(db, sender, "nonexistent@example.invalid")
	if sender.calls != 3 {
		t.Fatal("email sent for nonexistent account")
	}
}

type channelRecoveryMailer struct{ links chan string }

func (m *channelRecoveryMailer) Enabled() bool { return true }
func (m *channelRecoveryMailer) SendPasswordReset(_, _, link string) error {
	m.links <- link
	return nil
}

func TestRecoveryRoutesPostgres(t *testing.T) {
	dsn := os.Getenv("BRIWORLD_TEST_POSTGRES")
	if dsn == "" {
		t.Skip("local PostgreSQL fixture not configured")
	}
	if !strings.Contains(dsn, "host=127.0.0.1") {
		t.Fatal("fixture must be local")
	}
	gdb, err := database.NewGorm(dsn)
	if err != nil {
		t.Fatal(err)
	}
	db := gdb.DB
	user := models.User{ID: uuid.New(), Username: "fixture" + uuid.NewString()[:8], Email: uuid.NewString() + "@example.invalid", PasswordHash: "old"}
	if err = db.Create(&user).Error; err != nil {
		t.Fatal(err)
	}
	defer db.Delete(&models.User{}, "id = ?", user.ID)
	m := &channelRecoveryMailer{links: make(chan string, 1)}
	h := NewPasswordResetHandler(m)
	app := fiber.New()
	app.Post("/api/v2/auth/forgot-password", h.RequestPasswordReset)
	app.Post("/api/v2/auth/reset-password", h.ResetPassword)
	post := func(path string, data map[string]string) (int, string) {
		b, e := json.Marshal(data)
		if e != nil {
			t.Fatal(e)
		}
		req := httptest.NewRequest("POST", path, strings.NewReader(string(b)))
		req.Header.Set("Content-Type", "application/json")
		res, e := app.Test(req, 5000)
		if e != nil {
			t.Fatal(e)
		}
		defer res.Body.Close()
		b, e = io.ReadAll(res.Body)
		if e != nil {
			t.Fatal(e)
		}
		return res.StatusCode, string(b)
	}
	status, known := post("/api/v2/auth/forgot-password", map[string]string{"email": user.Email})
	if status != 200 {
		t.Fatal("recovery request rejected")
	}
	var link string
	select {
	case link = <-m.links:
	case <-time.After(5 * time.Second):
		t.Fatal("no reset email issued")
	}
	u, err := url.Parse(link)
	if err != nil {
		t.Fatal(err)
	}
	token := u.Query().Get("token")
	status, unknown := post("/api/v2/auth/forgot-password", map[string]string{"email": "unknown-" + uuid.NewString() + "@example.invalid"})
	if status != 200 || known != unknown {
		t.Fatal("account existence leaked through endpoint")
	}
	password := "ExampleNewPassword!123"
	status, _ = post("/api/v2/auth/reset-password", map[string]string{"token": token, "password": password})
	if status != 200 {
		t.Fatal("reset link failed through HTTP route")
	}
	status, _ = post("/api/v2/auth/reset-password", map[string]string{"token": token, "password": password})
	if status != 400 {
		t.Fatal("same link could be used twice")
	}
	var updated models.User
	if err = db.First(&updated, "id = ?", user.ID).Error; err != nil {
		t.Fatal(err)
	}
	if !utils.VerifyPassword(updated.PasswordHash, password) || updated.ResetToken != "" {
		t.Fatal("reset did not change credentials atomically")
	}
	// Ensure async work is done before closing the fixture DB.
	deadline := time.Now().Add(5 * time.Second)
	for len(h.slots) > 0 && time.Now().Before(deadline) {
		time.Sleep(5 * time.Millisecond)
	}
	if len(h.slots) > 0 {
		t.Fatal("recovery background work did not finish")
	}
}
