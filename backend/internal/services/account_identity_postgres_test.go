package services

import (
	"briworld/internal/database"
	"briworld/internal/models"
	"briworld/internal/utils"
	"context"
	"errors"
	"os"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/google/uuid"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

func TestAccountIdentityPostgres(t *testing.T) {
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
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	svc := NewAuthServiceGorm(&database.GormDB{DB: db})
	prefix := "qa" + uuid.NewString()[:8]
	defer db.Where("LOWER(username) LIKE ?", prefix+"%").Delete(&models.User{})
	hash, err := utils.HashPassword("StrongPassword9!")
	if err != nil {
		t.Fatal(err)
	}
	email := prefix + "@example.invalid"
	var wg sync.WaitGroup
	results := make(chan error, 2)
	for i := 0; i < 2; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			name, e := prefix, email
			if i == 1 {
				name, e = strings.ToUpper(name), strings.ToUpper(e)
			}
			_, err := svc.RegisterUser(ctx, name, e, hash)
			results <- err
		}(i)
	}
	wg.Wait()
	close(results)
	wins, duplicates := 0, 0
	for err := range results {
		if err == nil {
			wins++
		} else if errors.Is(err, database.ErrIdentityTaken) {
			duplicates++
		} else {
			t.Fatal(err)
		}
	}
	if wins != 1 || duplicates != 1 {
		t.Fatalf("concurrent case-insensitive duplicate accepted: %d %d", wins, duplicates)
	}
	if _, err = svc.RegisterUser(ctx, prefix+"other", strings.ToUpper(email), hash); !errors.Is(err, database.ErrIdentityTaken) {
		t.Fatal("duplicate email accepted")
	}
	if _, err = svc.RegisterUser(ctx, strings.ToUpper(prefix), prefix+"other@example.invalid", hash); !errors.Is(err, database.ErrIdentityTaken) {
		t.Fatal("duplicate username accepted")
	}
	if _, err = svc.LoginUser(ctx, strings.ToUpper(email), "StrongPassword9!"); err != nil {
		t.Fatal("case-insensitive login failed", err)
	}
	// Simulate preexisting legacy case variants without migrating or reassigning.
	legacy := prefix + "legacy@example.invalid"
	u1 := models.User{Username: prefix + "first", Email: legacy, PasswordHash: hash}
	u2 := models.User{Username: prefix + "second", Email: strings.ToUpper(legacy), PasswordHash: hash}
	if err = db.Create(&u1).Error; err != nil {
		t.Fatal(err)
	}
	if err = db.Create(&u2).Error; err != nil {
		t.Fatal(err)
	}
	exact, err := database.FindAccountByEmail(db, legacy)
	if err != nil || exact.ID != u1.ID {
		t.Fatal("exact legacy identity no longer works")
	}
	_, err = database.FindAccountByEmail(db, prefix+"LEGACY@example.invalid")
	if !errors.Is(err, gorm.ErrRecordNotFound) {
		t.Fatal("ambiguous legacy address selected an arbitrary account")
	}
}
