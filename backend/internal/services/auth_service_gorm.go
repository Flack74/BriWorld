package services

import (
	"briworld/internal/database"
	"briworld/internal/models"
	"briworld/internal/utils"
	"context"
	"fmt"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type AuthServiceGorm struct {
	db *database.GormDB
}

func NewAuthServiceGorm(db *database.GormDB) *AuthServiceGorm {
	return &AuthServiceGorm{db: db}
}

func (s *AuthServiceGorm) RegisterUser(ctx context.Context, username, email, passwordHash string) (*models.User, error) {
	user := &models.User{
		Username:     username,
		Email:        email,
		PasswordHash: passwordHash,
	}

	if err := s.db.DB.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := database.LockAccountIdentity(tx, "email", email); err != nil {
			return err
		}
		if err := database.LockAccountIdentity(tx, "username", username); err != nil {
			return err
		}
		var count int64
		if err := tx.Model(&models.User{}).Where("LOWER(email) = LOWER(?) OR LOWER(username) = LOWER(?)", email, username).Count(&count).Error; err != nil {
			return err
		}
		if count != 0 {
			return database.ErrIdentityTaken
		}
		return tx.Create(user).Error
	}); err != nil {
		return nil, fmt.Errorf("failed to create user: %w", err)
	}

	return user, nil
}

func (s *AuthServiceGorm) LoginUser(ctx context.Context, email, password string) (*models.User, error) {
	user, err := database.FindAccountByEmail(s.db.DB.WithContext(ctx), email)
	if err != nil {
		return nil, fmt.Errorf("user not found")
	}

	if !utils.VerifyPassword(user.PasswordHash, password) {
		return nil, fmt.Errorf("invalid password")
	}

	return user, nil
}

func (s *AuthServiceGorm) GetUserByID(ctx context.Context, id uuid.UUID) (*models.User, error) {
	var user models.User
	if err := s.db.DB.WithContext(ctx).First(&user, id).Error; err != nil {
		return nil, err
	}
	return &user, nil
}
