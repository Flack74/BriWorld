package handlers

import (
	"bytes"
	"encoding/json"
	"image"
	"image/png"
	"mime/multipart"
	"net/http/httptest"
	"strings"
	"testing"

	"briworld/internal/models"
	"github.com/gofiber/fiber/v2"
	"github.com/google/uuid"
)

func TestBannerLayoutSchema(t *testing.T) {
	for _, raw := range []string{`{"banner_media":{"scale":1.2,"offset_x":-20,"offset_y":30}}`, `{}`, ""} {
		if _, err := cleanBannerLayout(raw); err != nil {
			t.Errorf("valid layout rejected: %v", err)
		}
	}
	for _, raw := range []string{`{"banner_media":{"scale":99}}`, `{"banner_media":{"offset_x":241}}`, `{"banner_media":{"asset_url":"https://other.example"}}`, `{"unknown":"value"}`, `{} {}`, strings.Repeat(" ", 2049)} {
		if _, err := cleanBannerLayout(raw); err == nil {
			t.Errorf("invalid layout accepted: %q", raw)
		}
	}
	if !validPreset("rain") || validPreset("https://other.example") {
		t.Fatal("preset allowlist failure")
	}
}
func TestUploadImageSignature(t *testing.T) {
	var pngBytes bytes.Buffer
	if err := png.Encode(&pngBytes, image.NewRGBA(image.Rect(0, 0, 8, 8))); err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		name    string
		body    []byte
		allowed bool
	}{
		{"image.png", pngBytes.Bytes(), true},
		{"image.jpg", pngBytes.Bytes(), false},
		{"image.svg", []byte("<svg/>"), false},
		{"image.png", []byte("<html>bad</html>"), false},
		{"image.json", []byte("{}"), false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var payload bytes.Buffer
			writer := multipart.NewWriter(&payload)
			part, err := writer.CreateFormFile("image", tc.name)
			if err != nil {
				t.Fatal(err)
			}
			part.Write(tc.body)
			writer.Close()
			req := httptest.NewRequest("POST", "/", &payload)
			req.Header.Set("Content-Type", writer.FormDataContentType())
			if err = req.ParseMultipartForm(1024 * 1024); err != nil {
				t.Fatal(err)
			}
			defer req.MultipartForm.RemoveAll()
			_, _, err = validateAssetFile(req.MultipartForm.File["image"][0], map[string]bool{"image": true, "gif": true})
			if (err == nil) != tc.allowed {
				t.Fatalf("unexpected image result: %v", err)
			}
		})
	}
}
func TestPublicRankDoesNotSerializePrivateUser(t *testing.T) {
	u := models.User{ID: uuid.New(), Username: "fixture", Email: "secret@example.test", SessionID: "secret-session", PasswordHash: "secret-hash", ProfileCustomizationJSON: "secret-config"}
	b, err := json.Marshal(publicLeaderboardEntry(u, 1))
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(b), "secret") || strings.Contains(string(b), "\"email\"") || strings.Contains(string(b), "\"session_id\"") {
		t.Fatal("private field serialized")
	}
}
func TestUnverifiedWritesDisabled(t *testing.T) {
	app := fiber.New()
	h := &ProfileHandler{}
	a := &AvatarHandler{}
	app.Post("/daily", CompleteChallenge)
	app.Put("/custom", h.SaveCustomization)
	app.Post("/asset", a.UploadProfileAsset)
	for _, tc := range []struct{ method, path string }{{"POST", "/daily"}, {"PUT", "/custom"}, {"POST", "/asset"}} {
		req := httptest.NewRequest(tc.method, tc.path, strings.NewReader(`{"score":999999,"asset_url":"https://other.example"}`))
		req.Header.Set("Content-Type", "application/json")
		res, err := app.Test(req)
		if err != nil || res.StatusCode != 403 {
			t.Fatalf("unsafe write was not disabled: %v %v", res, err)
		}
	}
}
