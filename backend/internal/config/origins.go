package config

import (
	"net/url"
	"os"
	"strings"
)

// Browser origins must be exact. Ignore wildcard and malformed legacy settings;
// the known production origins are always available without accepting arbitrary sites.
func AllowedOrigins(env string) []string {
	candidates := []string{}
	if env == "production" {
		candidates = append(candidates, "https://bri-world.vercel.app", "https://briworld.onrender.com")
	} else {
		candidates = append(candidates, "http://localhost:5173", "http://localhost:3000", "http://127.0.0.1:5173")
	}
	candidates = append(candidates, strings.Split(os.Getenv("ALLOWED_ORIGINS"), ",")...)
	seen := map[string]bool{}
	out := []string{}
	for _, v := range candidates {
		v = strings.TrimSpace(v)
		u, err := url.Parse(v)
		if err != nil || u == nil || u.Host == "" || u.User != nil || u.Path != "" || u.RawQuery != "" || u.Fragment != "" || strings.Contains(v, "*") {
			continue
		}
		if env == "production" && u.Scheme != "https" {
			continue
		}
		if u.Scheme != "https" && u.Scheme != "http" {
			continue
		}
		if !seen[v] {
			seen[v] = true
			out = append(out, v)
		}
	}
	return out
}
