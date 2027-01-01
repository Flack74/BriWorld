package ws

import (
	"briworld/internal/database"
	"briworld/internal/domain"
	"briworld/internal/models"
	redisClient "briworld/internal/redis"
	"context"
	"log"
	"time"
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
	for player := range r.GameState.Scores {
		r.GameState.Scores[player] = 0
	}
	r.GameState.CurrentRound = 0
	r.partyEngine = nil
	r.partyVersion = 0
	r.roundEpoch++
	r.GameState.Question = nil
	r.GameState.Answered = make(map[string]bool)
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

func cleanupRoomResources(roomID string) {
	GetStateManager().DeleteRoomState(roomID)
	GlobalHub.RemoveRoom(roomID)

	if redisClient.Client != nil {
		ctx := context.Background()
		redisClient.DeleteRoom(ctx, roomID)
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

	cleanupRoomResources(roomID)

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

	cleanupRoomResources(roomID)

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

	cleanupRoomResources(roomID)

	log.Printf("Room %s: Auto-cleaned after 90s inactivity", roomID)
}

// UpdatePlayerStats updates database statistics for all players after game ends.
func (r *Room) UpdatePlayerStats(scores map[string]int) {
	log.Printf("Updating player stats for room %s with scores: %v", r.ID, scores)

	// Find winner (highest score)
	maxScore := 0
	for _, score := range scores {
		if score > maxScore {
			maxScore = score
		}
	}

	// Update stats for each player
	for username, score := range scores {
		r.mu.RLock()
		userID := r.authenticatedUsers[username]
		r.mu.RUnlock()
		if userID == "" {
			continue
		} // guests cannot modify registered accounts
		isWinner := score == maxScore && maxScore > 0
		winValue := 0
		if isWinner {
			winValue = 1
		}

		log.Printf("Updating %s: score=%d, isWinner=%v, maxScore=%d",
			username, score, isWinner, maxScore)

		if db := database.GetDB(); db != nil {
			// Calculate rating change based on performance
			ratingService := &domain.RatingService{}
			performanceScore := score
			ratingChange := ratingService.CalculateRatingChange(performanceScore, isWinner)
			var user models.User
			if err := db.DB.Where("id = ?", userID).First(&user).Error; err == nil {
				newRank, newTier := models.GetRankFromRating(max(0, user.Rating+ratingChange))
				if err := db.DB.Exec(`
					UPDATE users 
					SET total_points = total_points + ?,
						total_games = total_games + 1,
						total_wins = total_wins + ?,
						win_streak = CASE WHEN ? = 1 THEN win_streak + 1 ELSE 0 END,
						longest_win_streak = CASE 
							WHEN ? = 1 AND win_streak + 1 > longest_win_streak 
							THEN win_streak + 1 
							ELSE longest_win_streak 
						END,
						rating = GREATEST(0, rating + ?),
						rank = ?,
						rank_tier = ?
					WHERE id = ?
				`, score, winValue, winValue, winValue, ratingChange, newRank, newTier, userID).Error; err != nil {
					log.Printf("Error updating stats for %s: %v", username, err)
				} else {
					log.Printf("Successfully updated stats for %s (rating change: %+d)", username, ratingChange)
				}
				continue
			}

			if err := db.DB.Exec(`
				UPDATE users 
				SET total_points = total_points + ?,
					total_games = total_games + 1,
					total_wins = total_wins + ?,
					win_streak = CASE WHEN ? = 1 THEN win_streak + 1 ELSE 0 END,
					longest_win_streak = CASE 
						WHEN ? = 1 AND win_streak + 1 > longest_win_streak 
						THEN win_streak + 1 
						ELSE longest_win_streak 
					END,
					rating = GREATEST(0, rating + ?)
				WHERE id = ?
			`, score, winValue, winValue, winValue, ratingChange, userID).Error; err != nil {
				log.Printf("Error updating stats for %s: %v", username, err)
			} else {
				log.Printf("Successfully updated stats for %s (rating change: %+d)", username, ratingChange)
			}
		}
	}
}
