package database

import (
	"briworld/internal/models"
	"errors"
	"strings"

	"gorm.io/gorm"
)

var ErrIdentityTaken = errors.New("account identity already exists")

// LockAccountIdentity serializes registration and profile rename checks using
// PostgreSQL's case-folding rules. No migration or rewriting legacy accounts.
// Call only inside a transaction. Registrations acquire email before username;
// renames acquire only username, so these paths do not invert lock ordering.
func LockAccountIdentity(tx *gorm.DB, field, value string) error {
	if field != "email" && field != "username" {
		return errors.New("invalid account identity field")
	}
	return tx.Exec("SELECT pg_advisory_xact_lock(hashtextextended(? || lower(?), 0))", "briworld:"+field+":", value).Error
}

// FindAccountByEmail preserves exact legacy addresses. If the exact address
// is absent, accept a case-insensitive match only when it is unambiguous.
// Multiple legacy accounts differing only by case must never be arbitrarily
// selected for login or password recovery.
func FindAccountByEmail(db *gorm.DB, email string) (*models.User, error) {
	email = strings.TrimSpace(email)
	var user models.User
	result := db.Where("email = ?", email).Limit(1).Find(&user)
	if result.Error != nil {
		return nil, result.Error
	}
	if result.RowsAffected == 1 {
		return &user, nil
	}
	var users []models.User
	if err := db.Where("LOWER(email) = LOWER(?)", email).Limit(2).Find(&users).Error; err != nil {
		return nil, err
	}
	if len(users) != 1 {
		return nil, gorm.ErrRecordNotFound
	}
	return &users[0], nil
}
