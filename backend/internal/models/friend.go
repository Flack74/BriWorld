package models

import (
	"time"

	"github.com/google/uuid"
)

// FriendRelationship is a single canonical pair of immutable account IDs.
// Directional block flags are private; a block clears any friendship or request.
// "none" is retained briefly to enforce the declined/cancelled-request cooldown.
type FriendRelationship struct {
	UserLow     uuid.UUID  `gorm:"type:uuid;primaryKey" json:"-"`
	UserHigh    uuid.UUID  `gorm:"type:uuid;primaryKey;index" json:"-"`
	RequestedBy *uuid.UUID `gorm:"type:uuid;index" json:"-"`
	Status      string     `gorm:"size:12;not null;default:none;index" json:"-"`
	LowBlocked  bool       `gorm:"not null;default:false" json:"-"`
	HighBlocked bool       `gorm:"not null;default:false" json:"-"`
	CreatedAt   time.Time  `json:"-"`
	UpdatedAt   time.Time  `json:"-"`
}

// FriendInvitation is private to its sender and intended recipient. RoomCode
// must never be serialized by listing endpoints. Only acceptance may return it.
type FriendInvitation struct {
	ID          uuid.UUID `gorm:"type:uuid;primaryKey" json:"-"`
	SenderID    uuid.UUID `gorm:"type:uuid;not null;uniqueIndex:idx_friend_invite_pair_room;index" json:"-"`
	RecipientID uuid.UUID `gorm:"type:uuid;not null;uniqueIndex:idx_friend_invite_pair_room;index" json:"-"`
	RoomCode    string    `gorm:"size:8;not null;uniqueIndex:idx_friend_invite_pair_room" json:"-"`
	Mode        string    `gorm:"size:32;not null" json:"-"`
	Status      string    `gorm:"size:12;not null;index" json:"-"`
	ExpiresAt   time.Time `gorm:"not null;index" json:"-"`
	CreatedAt   time.Time `json:"-"`
	UpdatedAt   time.Time `json:"-"`
}
