package middleware

import (
	"briworld/internal/utils"
	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
	"net/http/httptest"
	"testing"
)

func TestAccountMiddlewareRejectsGuestAndNilIdentityBeforeDB(t *testing.T) {
	const secret = "fixture-secret-only-not-production"
	app := fiber.New()
	app.Get("/", AuthMiddleware(secret), func(c *fiber.Ctx) error { t.Fatal("unauthorized caller reached endpoint"); return c.SendStatus(200) })
	for _, tc := range []struct{ id, email string }{{uuid.NewString(), ""}, {uuid.Nil.String(), "fixture@example.test"}, {"invalid", "fixture@example.test"}} {
		token, err := utils.GenerateJWT(tc.id, "fixture", tc.email, secret, 60)
		if err != nil {
			t.Fatal(err)
		}
		req := httptest.NewRequest("GET", "/", nil)
		req.Header.Set("Authorization", "Bearer "+token)
		res, err := app.Test(req)
		if err != nil || res.StatusCode != 401 {
			t.Fatalf("invalid identity not rejected: %v %v", res, err)
		}
	}
}
