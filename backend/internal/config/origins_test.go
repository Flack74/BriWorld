package config

import (
	"net/url"
	"strings"
	"testing"
)

func TestAllowedOriginsLegacyWildcard(t *testing.T) {
	t.Setenv("ALLOWED_ORIGINS", "*,https://*.vercel.app,http://localhost:5173,https://example.org/path,https://other.example")
	got := strings.Join(AllowedOrigins("production"), ",")
	if !strings.Contains(got, "https://bri-world.vercel.app") || !strings.Contains(got, "https://other.example") || strings.Contains(got, "*") || strings.Contains(got, "localhost") || strings.Contains(got, "/path") {
		t.Fatal("production allowlist unsafe")
	}
}
func TestDSNSecretEncoded(t *testing.T) {
	c := Config{DB: DBConfig{Host: "db.example", Port: "5432", User: "app", Password: "p@ss word:#", Name: "db", SSLMode: "require"}}
	u, e := url.Parse(c.GetDSN())
	if e != nil {
		t.Fatal(e)
	}
	pw, _ := u.User.Password()
	if pw != c.DB.Password {
		t.Fatal("password not decoded correctly")
	}
}
