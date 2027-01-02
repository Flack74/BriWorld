package ws

import (
	"briworld/internal/domain"
	"briworld/internal/game"
	redisClient "briworld/internal/redis"
	"context"
	"fmt"
	"log"
	"math"
	"time"
)

// StartGame initiates the game (only owner can start).
func (r *Room) StartGame(username string) {
	r.mu.Lock()

	if r.Owner != username {
		r.mu.Unlock()
		return
	}

	if r.GameState.Status != domain.RoomWaiting {
		r.mu.Unlock()
		return
	}

	// Validate minimum players for multiplayer rooms
	count := 0
	var ownerClient *Client
	for c := range r.Clients {
		if !c.IsSpectator {
			count++
		}
		if c.Username == username {
			ownerClient = c
		}
	}
	minimum := minPlayersForMode(r.GameState.GameMode, r.GameState.RoomType)
	if count < minimum {
		log.Printf("Cannot start multiplayer game in room %s: only %d player(s)", r.ID, len(r.Clients))
		r.mu.Unlock()
		if ownerClient != nil {
			r.SendToClient(ownerClient, "start_game_error", map[string]interface{}{"error": fmt.Sprintf("You need at least %d players to start this game.", minimum)})
		}
		return
	}

	// Start with the currently admitted roster; disconnected waiting-room
	// members cannot become phantom zero-point players in a fresh game.
	r.GameState.Scores = make(map[string]int)
	for c := range r.Clients {
		if !c.IsSpectator {
			r.GameState.Scores[c.Username] = 0
		}
	}
	r.GameState.CompletedRounds = 0
	r.GameState.CorrectRounds = make(map[string]int)
	r.GameState.Status = domain.RoomInProgress
	r.GameState.CurrentRound = 0

	r.mu.Unlock()

	// Send an authoritative state immediately before the first round starts.
	r.BroadcastMessage("game_started", r.BuildStatePayload())
	r.BroadcastStateSnapshot()
	// Start first round in background
	go r.StartRound()
}

// StartRound begins a new round with a new question.
func (r *Room) StartRound() {
	r.mu.RLock()
	isParty := IsPartyMode(r.GameState.GameMode)
	r.mu.RUnlock()
	if isParty {
		r.startParty()
		return
	}
	r.mu.Lock()

	if r.GameState.Status != domain.RoomInProgress {
		r.mu.Unlock()
		return
	}

	if r.GameState.RoundActive {
		r.mu.Unlock()
		return
	}
	r.GameState.CurrentRound++
	r.roundEpoch++
	epoch := r.roundEpoch
	r.roundEnding = false
	r.roundDeadline = time.Time{}
	r.GameState.RoundActive = true
	r.GameState.Answered = make(map[string]bool)
	r.GameState.Submitted = make(map[string]bool)

	// WORLD_MAP mode doesn't need questions
	if r.GameState.GameMode == "WORLD_MAP" {
		duration := 0
		if r.GameState.RoomType != "SINGLE" {
			duration = 180
			r.GameState.TotalRounds = 1
			r.GameState.RoundTimeLimit = duration
		}
		r.GameState.TimeRemaining = duration
		if duration > 0 {
			r.roundDeadline = time.Now().Add(time.Duration(duration) * time.Second)
		}
		r.mu.Unlock()
		if duration > 0 {
			go r.startCountdownTimer(duration, epoch)
		}
		log.Printf("World Map mode started in room %s", r.ID)
		r.BroadcastMessage("round_started", r.BuildStatePayload())
		r.BroadcastStateSnapshot()
		return
	}

	// Generate question for other modes
	question, err := game.Data.GenerateQuestion(r.GameState.GameMode, r.GameState.UsedCountries)
	if err != nil {
		log.Printf("Error generating question for room %s: %v", r.ID, err)
		r.mu.Unlock()
		r.EndGame()
		return
	}

	r.GameState.Question = question
	r.GameState.UsedCountries[question.CountryCode] = true

	// Use the configured room time limit instead of a hardcoded default.
	timeLimit := r.GameState.RoundTimeLimit
	if timeLimit <= 0 {
		timeLimit = 15
		r.GameState.RoundTimeLimit = timeLimit
	}
	r.GameState.TimeRemaining = timeLimit
	r.roundDeadline = time.Now().Add(time.Duration(timeLimit) * time.Second)

	r.mu.Unlock()

	log.Printf("Round started in room %s", r.ID)

	r.BroadcastMessage("round_started", r.BuildStatePayload())
	r.BroadcastStateSnapshot()

	// Start countdown timer if timed mode
	if timeLimit > 0 {
		go r.startCountdownTimer(timeLimit, epoch)
	}
}

// startCountdownTimer runs the countdown for a round.
func (r *Room) startCountdownTimer(duration int, epoch uint64) {
	ticker := time.NewTicker(1 * time.Second)
	defer ticker.Stop()

	r.mu.RLock()
	deadline := r.roundDeadline
	if r.roundEpoch != epoch || !r.GameState.RoundActive {
		r.mu.RUnlock()
		return
	}
	round := r.GameState.CurrentRound
	if deadline.IsZero() {
		r.mu.RUnlock()
		return
	}
	if redisClient.Client != nil {
		r.queueMirror(func(ctx context.Context) { _ = redisClient.SetTimerDeadline(ctx, r.ID, round, deadline.Unix()) })
	}
	r.mu.RUnlock()

	for {
		select {
		case <-ticker.C:
			r.mu.Lock()

			if !r.GameState.RoundActive || r.roundEnding || r.roundEpoch != epoch {
				r.mu.Unlock()
				return
			}

			timeRemaining := max(0, int(math.Ceil(time.Until(deadline).Seconds())))
			r.GameState.TimeRemaining = timeRemaining
			if timeRemaining <= 0 {
				r.roundEnding = true
			}
			r.mu.Unlock()

			// Broadcast time update
			r.BroadcastMessage("timer_update", map[string]interface{}{
				"time_remaining": timeRemaining,
				"deadline":       deadline.Unix(),
				"round_id":       epoch,
			})

			// End round when time expires
			if timeRemaining <= 0 {
				r.mu.RLock()
				isMap := r.GameState.GameMode == "WORLD_MAP"
				r.mu.RUnlock()
				if isMap {
					r.EndGame()
				} else {
					r.endRoundEpoch(epoch)
				}
				return
			}

		case <-r.ctx.Done():
			return
		}
	}
}

// EndRound concludes the current round and determines next action.
func (r *Room) EndRound() {
	r.mu.RLock()
	epoch := r.roundEpoch
	r.mu.RUnlock()
	r.endRoundEpoch(epoch)
}
func (r *Room) endRoundEpoch(epoch uint64) {
	r.mu.Lock()

	if !r.GameState.RoundActive || r.roundEpoch != epoch {
		r.mu.Unlock()
		return
	}

	r.GameState.RoundActive = false
	r.roundEnding = false
	r.recordQuizRoundLocked()
	correctAnswer := ""
	if r.GameState.Question != nil {
		correctAnswer = r.GameState.Question.CountryName
	}
	currentRound := r.GameState.CurrentRound
	totalRounds := r.GameState.TotalRounds
	scores := cloneStringIntMap(r.GameState.Scores)
	answered := cloneStringBoolMap(r.GameState.Answered)
	submitted := cloneStringBoolMap(r.GameState.Submitted)
	if redisClient.Client != nil {
		r.queueMirror(func(ctx context.Context) { _ = redisClient.ClearTimer(ctx, r.ID) })
	}
	r.mu.Unlock()

	log.Printf("Round %d ended in room %s. Correct answer: %s",
		currentRound, r.ID, correctAnswer)

	// Broadcast round results
	r.BroadcastMessage("round_ended", map[string]interface{}{
		"correct_answer": correctAnswer,
		"scores":         scores,
		"round_id":       epoch,
		"answered":       answered,
		"submitted":      submitted,
	})
	r.BroadcastStateSnapshot()

	// Check if game is complete
	if currentRound >= totalRounds {
		time.Sleep(1 * time.Second)
		if r.sameEpoch(epoch) {
			r.EndGame()
		}
	} else {
		// Start next round after delay
		time.Sleep(2 * time.Second)
		if r.sameEpoch(epoch) {
			r.StartRound()
		}
	}
}

// Record one resolved question per round, regardless of incorrect attempts.
func (r *Room) recordQuizRoundLocked() {
	g := r.GameState
	if IsPartyMode(g.GameMode) || g.GameMode == "WORLD_MAP" || g.Question == nil || g.CurrentRound <= g.CompletedRounds || g.CurrentRound > g.TotalRounds {
		return
	}
	g.CompletedRounds = g.CurrentRound
	if g.CorrectRounds == nil {
		g.CorrectRounds = make(map[string]int)
	}
	for name, answered := range g.Answered {
		if answered {
			g.CorrectRounds[name]++
		}
	}
}

// EndGame concludes the game and updates player statistics.
func (r *Room) EndGame() {
	r.mu.Lock()
	if r.GameState.Status == domain.RoomCompleted || r.GameState.Status == domain.RoomClosed {
		r.mu.Unlock()
		return
	}
	r.GameState.Status = domain.RoomCompleted
	r.GameState.RoundActive = false
	r.roundEnding = false
	// The final private party frame already has a fresh epoch. Preserve it
	// through completion so clients can pair it with the public result. The
	// completed room status itself rejects all subsequent actions.
	if r.partyEngine == nil || r.partyEngine.Snapshot("").Phase != "done" {
		r.roundEpoch++
	}

	mode := r.GameState.GameMode
	roomType := r.GameState.RoomType
	// Calculate final scores
	scores := cloneStringIntMap(r.GameState.Scores)
	// Capture identities with the match, before anyone can leave or rematch.
	participants := cloneStringStringMap(r.authenticatedUsers)
	// Publish the final result before another message can reset the room.
	// Building the payload after Unlock could label a rematch as completed.
	r.BroadcastMessage("game_completed", r.buildStatePayloadLocked())

	r.mu.Unlock()

	log.Printf("Game ended in room %s. Final scores: %v", r.ID, scores)

	// Update player stats in database
	if !IsPartyMode(mode) && roomType != "SINGLE" {
		go r.UpdatePlayerStats(scores, participants)
	}

	r.BroadcastStateSnapshot()
}

func (r *Room) sameEpoch(epoch uint64) bool {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return r.roundEpoch == epoch && !r.isCleanedUp && r.GameState.Status == domain.RoomInProgress
}
