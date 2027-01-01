package utils

import (
	"fmt"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

type Claims struct {
	UserID         string `json:"user_id"`
	Username       string `json:"username"`
	Email          string `json:"email"`
	SessionVersion string `json:"session_version,omitempty"`
	jwt.RegisteredClaims
}

func GenerateJWT(userID, username, email, secret string, expiry int, session ...string) (string, error) {
	claims := Claims{
		UserID:   userID,
		Username: username,
		Email:    email,
		RegisteredClaims: jwt.RegisteredClaims{
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(time.Duration(expiry) * time.Second)),
			IssuedAt:  jwt.NewNumericDate(time.Now()),
		},
	}

	if len(session) > 0 {
		claims.SessionVersion = AccountSessionVersion(session[0])
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString([]byte(secret))
}

func ValidateJWT(tokenString, secret string) (*Claims, error) {
	token, err := jwt.ParseWithClaims(tokenString, &Claims{}, func(token *jwt.Token) (interface{}, error) {
		if token.Method != jwt.SigningMethodHS256 {
			return nil, fmt.Errorf("unexpected signing method: %v", token.Header["alg"])
		}
		return []byte(secret), nil
	}, jwt.WithValidMethods([]string{"HS256"}), jwt.WithExpirationRequired())

	if err != nil {
		return nil, err
	}

	claims, ok := token.Claims.(*Claims)
	if !ok || !token.Valid {
		return nil, fmt.Errorf("invalid token")
	}

	return claims, nil
}

// Existing legacy SessionID values are not authentication state. A reset sets
// a version marker; all tokens issued before that reset then cease to match.
func AccountSessionVersion(stored string) string {
	if strings.HasPrefix(stored, "reset:") {
		return stored
	}
	return ""
}
func AccountSessionMatches(claims *Claims, stored string) bool {
	return claims != nil && claims.SessionVersion == AccountSessionVersion(stored)
}
