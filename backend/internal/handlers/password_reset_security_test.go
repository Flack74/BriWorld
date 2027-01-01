package handlers

import (
	"github.com/gofiber/fiber/v2"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestRecoveryDigest(t *testing.T) {
	token := strings.Repeat("a", 64)
	digest, ok := recoveryDigest(token)
	if !ok || len(digest) != 64 || digest == token {
		t.Fatal("invalid hash")
	}
	if _, ok = recoveryDigest("legacy"); ok {
		t.Fatal("invalid accepted")
	}
	if _, ok = recoveryDigest(strings.Repeat("z", 64)); ok {
		t.Fatal("invalid hex accepted")
	}
}
func TestRecoveryCanonicalHost(t *testing.T) {
	t.Setenv("ENV", "production")
	for _, raw := range []string{"", "http://evil.test", "https://evil.test/path", "https://example.test?x=1", "//evil.test", "https://admin@evil.test"} {
		t.Setenv("FRONTEND_URL", raw)
		if recoveryFrontendURL() != "https://bri-world.vercel.app" {
			t.Fatalf("invalid origin accepted: %q", raw)
		}
	}
	t.Setenv("FRONTEND_URL", "https://briworld.example/")
	if recoveryFrontendURL() != "https://briworld.example" {
		t.Fatal("trusted config not honored")
	}
}
func TestRecoveryRequestGeneric(t *testing.T) {
	// No real DB or email; saturate slots to verify response independent of username.
	h := NewPasswordResetHandler()
	for i := 0; i < cap(h.slots); i++ {
		h.slots <- struct{}{}
	}
	app := fiber.New()
	app.Post("/", h.RequestPasswordReset)
	for _, email := range []string{"a@example.test", "b@example.test", "bad"} {
		req := httptest.NewRequest("POST", "/", strings.NewReader(`{"email":"`+email+`"}`))
		req.Header.Set("Content-Type", "application/json")
		res, err := app.Test(req)
		if err != nil || res.StatusCode != 200 {
			t.Fatal("account existence leaked")
		}
	}
}
