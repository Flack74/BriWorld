package utils

import (
	"net/url"
	"path"
	"strings"
)

func SafeProfileImageURL(raw string) string {
	u, err := url.Parse(raw)
	if err != nil || u.User != nil || u.RawQuery != "" || u.Fragment != "" {
		return ""
	}
	ext := strings.ToLower(path.Ext(u.Path))
	switch ext {
	case ".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif":
	default:
		return ""
	}
	if u.Scheme == "" && u.Host == "" && strings.HasPrefix(u.Path, "/uploads/briworld/") && path.Clean(u.Path) == u.Path {
		return raw
	}
	if u.Scheme == "https" && u.Host == "res.cloudinary.com" && strings.Contains(u.Path, "/image/upload/") {
		return raw
	}
	return ""
}
