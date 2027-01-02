package ws

import (
	"briworld/internal/database"
	"briworld/internal/domain"
	"briworld/internal/models"
	redisClient "briworld/internal/redis"
	"context"
	"log"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// RestartGame resets the game state and starts a new game.
func (r *Room) RestartGame(username string) {
	r.mu.Lock()

	// Only owner can restart
	if r.Owner != username || r.GameState.Status == domain.RoomInProgress {
		r.mu.Unlock()
		return
	}

	// Reset game state but keep players and settings
	// Only connected admitted players belong to the next lobby. The old
	// match was already captured for scoring; discard departed identities now.
	connected := make(map[string]bool, len(r.Clients))
	r.GameState.Scores = make(map[string]int)
	for c := range r.Clients {
		connected[c.Username] = true
		if !c.IsSpectator {
			r.GameState.Scores[c.Username] = 0
		}
	}
	for name := range r.memberships {
		if !connected[name] {
			delete(r.memberships, name)
			delete(r.authenticatedUsers, name)
			delete(r.GameState.PlayerColors, name)
		}
	}
	r.GameState.CurrentRound = 0
	r.GameState.CompletedRounds = 0
	r.GameState.CorrectRounds = make(map[string]int)
	r.partyEngine = nil
	r.partyVersion = 0
	r.partyActionLimits = nil
	r.roundEpoch++
	r.roundDeadline = time.Time{}
	r.GameState.Question = nil
	r.GameState.Answered = make(map[string]bool)
	r.GameState.Submitted = make(map[string]bool)
	r.GameState.RoundActive = false
	r.roundEnding = false
	r.GameState.UsedCountries = make(map[string]bool)
	r.GameState.PaintedCountries = make(map[string]string)
	r.GameState.EliminatedPlayers = make(map[string]bool)
	r.GameState.ActivePlayers = 0

	// For single player, start immediately
	if r.GameState.RoomType == "SINGLE" {
		r.GameState.Status = domain.RoomInProgress
		r.GameState.CurrentRound = 0
		r.mu.Unlock()
		r.StartRound()
	} else {
		// For multiplayer, go to waiting room
		r.GameState.Status = domain.RoomWaiting
		r.mu.Unlock()
		r.BroadcastMessage("game_restarted", r.BuildStatePayload())
		r.BroadcastRoomUpdate()
	}

	log.Printf("Game restarted in room %s by %s", r.ID, username)
}

func (r *Room) cleanupRoomResources() {
	roomID := r.ID
	GetStateManager().DeleteRoomState(roomID)
	GlobalHub.RemoveRoom(roomID)

	if redisClient.Client != nil {
		r.awaitMirrorStop()
		ctx, cancel := context.WithTimeout(context.Background(), roomMirrorTimeout)
		defer cancel()
		_ = redisClient.DeleteRoom(ctx, roomID)
	}
}

// CloseRoom closes the room and kicks all players.
func (r *Room) CloseRoom(username string) {
	if r == nil {
		log.Printf("CloseRoom called on nil room")
		return
	}

	r.mu.Lock()
	if r.Owner != username {
		r.mu.Unlock()
		return
	}
	if r.isCleanedUp {
		r.mu.Unlock()
		return
	}

	r.GameState.Status = domain.RoomClosed
	r.GameState.RoundActive = false
	roomID := r.ID
	r.mu.Unlock()

	// Notify all clients
	r.BroadcastMessage("room_closed", map[string]interface{}{
		"message": "Room has been closed by the owner",
	})

	// Wait for broadcast to complete
	time.Sleep(100 * time.Millisecond)

	// Close all client connections
	r.mu.Lock()
	for client := range r.Clients {
		client.closeSend()
		if client.Conn != nil {
			client.Conn.Close()
		}
	}
	r.Clients = make(map[*Client]bool)
	r.isCleanedUp = true
	r.mu.Unlock()

	// Cancel context to stop all goroutines
	r.cancel()

	r.cleanupRoomResources()

	log.Printf("Room %s closed and removed by %s", roomID, username)
}

// AutoCleanup automatically cleans up inactive rooms.
func (r *Room) AutoCleanup() {
	r.mu.Lock()
	if r.isCleanedUp {
		r.mu.Unlock()
		return
	}
	if len(r.Clients) > 0 {
		// Users reconnected - cancel cleanup
		r.inactiveRoundCount++
		r.mu.Unlock()
		log.Printf("Room %s cleanup cancelled - users reconnected", r.ID)
		return
	}

	r.GameState.Status = domain.RoomClosed
	r.GameState.RoundActive = false
	roomID := r.ID
	r.isCleanedUp = true
	r.mu.Unlock()

	// Cancel context
	r.cancel()

	r.cleanupRoomResources()

	log.Printf("Room %s auto-cleaned due to inactivity", roomID)
}

// ScheduleCleanup schedules room cleanup after 90 seconds of inactivity.
func (r *Room) ScheduleCleanup() {
	log.Printf("Room %s: Starting 90-second cleanup timer", r.ID)
	r.mu.RLock()
	generation := r.inactiveRoundCount
	r.mu.RUnlock()
	timer := time.NewTimer(90 * time.Second)
	defer timer.Stop()
	select {
	case <-timer.C:
	case <-r.ctx.Done():
		return
	}

	r.mu.Lock()
	if r.inactiveRoundCount != generation {
		r.mu.Unlock()
		return
	}
	if len(r.Clients) > 0 {
		// Users reconnected - cancel cleanup
		r.inactiveRoundCount++
		r.mu.Unlock()
		log.Printf("Room %s: Cleanup cancelled - users reconnected", r.ID)
		return
	}

	if r.isCleanedUp {
		r.mu.Unlock()
		return
	}

	r.GameState.Status = domain.RoomClosed
	r.GameState.RoundActive = false
	roomID := r.ID
	r.isCleanedUp = true
	r.mu.Unlock()

	// Cancel context
	r.cancel()

	r.cleanupRoomResources()

	log.Printf("Room %s: Auto-cleaned after 90s inactivity", roomID)
}

// UpdatePlayerStats updates database statistics for all players after game ends.
func (r *Room) UpdatePlayerStats(scores map[string]int, participants map[string]string) {
	maxScore := 0
	for _, score := range scores {
		if score > maxScore {
			maxScore = score
		}
	}
	db := database.GetDB()
	if db == nil {
		return
	}
	for username, score := range scores {
		userID := participants[username]
		if userID == "" {
			continue
		}
		winner := score == maxScore && maxScore > 0
		winValue := 0
		if winner {
			winValue = 1
		}
		change := (&domain.RatingService{}).CalculateRatingChange(score, winner)
		// Lock the account row while deriving rating and rank, so simultaneous
		// matches cannot leave the rank inconsistent with the stored rating.
		err := db.DB.Transaction(func(tx *gorm.DB) error {
			var user models.User
			if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Select("id", "rating").Where("id = ? AND is_active = ?", userID, true).First(&user).Error; err != nil {
				return err
			}
			rating := max(0, user.Rating+change)
			rank, tier := models.GetRankFromRating(rating)
			return tx.Exec(`
				UPDATE users SET total_points = total_points + ?,
					total_games = total_games + 1,
					total_wins = total_wins + ?,
					win_streak = CASE WHEN ? = 1 THEN win_streak + 1 ELSE 0 END,
					longest_win_streak = CASE WHEN ? = 1 AND win_streak + 1 > longest_win_streak THEN win_streak + 1 ELSE longest_win_streak END,
					rating = ?, rank = ?, rank_tier = ?, updated_at = CURRENT_TIMESTAMP
				WHERE id = ?
			`, score, winValue, winValue, winValue, rating, rank, tier, userID).Error
		})
		if err != nil {
			log.Printf("Error updating ranked stats in room %s: %v", r.ID, err)
		}
	}
}
