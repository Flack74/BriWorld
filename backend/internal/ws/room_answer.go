package ws

import (
	"briworld/internal/game"
	redisClient "briworld/internal/redis"
	"briworld/internal/utils"
	"context"
	"encoding/json"
	"log"
	"strings"
	"time"
)

// HandleAnswer processes a player's answer submission.
func (r *Room) HandleAnswer(client *Client, payload interface{}) {
	data, err := json.Marshal(payload)
	if err != nil {
		return
	}
	var answerData struct {
		Answer  string `json:"answer"`
		RoundID uint64 `json:"round_id"`
	}
	if json.Unmarshal(data, &answerData) != nil {
		return
	}
	answer := strings.TrimSpace(answerData.Answer)
	if answer == "" || len(answer) > 128 {
		return
	}
	r.mu.Lock()
	// Test callers without a principal are internal. Every live socket is bound
	// to the member map and the server-issued round identifier.
	if client.IsSpectator || (client.Principal != "" && (!r.Clients[client] || answerData.RoundID != r.roundEpoch)) || r.roundEnding || !r.GameState.RoundActive || r.GameState.Question == nil || r.GameState.Answered[client.Username] {
		r.mu.Unlock()
		return
	}
	correctAnswer := r.GameState.Question.CountryName
	targetCode := r.GameState.Question.CountryCode
	isCorrect := false
	if code, _ := game.Data.FindCountryByName(answer); code != "" {
		isCorrect = code == targetCode
	} else {
		distance := 1
		if len(correctAnswer) >= 8 && len(answer) >= 6 {
			distance = 2
		}
		isCorrect = utils.FuzzyMatch(answer, correctAnswer, distance)
	}
	gameMode := r.GameState.GameMode
	epoch := r.roundEpoch
	if !isCorrect {
		r.mu.Unlock()
		r.SendToClient(client, "answer_submitted", map[string]interface{}{"is_correct": false, "player": client.Username})
		return
	}
	r.GameState.Answered[client.Username] = true
	points := 25 + r.GameState.TimeRemaining*5
	if points > 100 {
		points = 100
	}
	if points < 25 {
		points = 25
	}
	r.GameState.Scores[client.Username] += points
	score := r.GameState.Scores[client.Username]
	scores := cloneStringIntMap(r.GameState.Scores)
	// Flag is first-answer wins: stop exactly once under lock.
	end := gameMode == "FLAG" || gameMode == "FLAG_QUIZ" || r.allActiveDecidedLocked()
	// Mark first-answer winner immediately. End-round checks the epoch and still
	// transitions the round exactly once using a separate closed marker.
	if end {
		r.roundEnding = true
	}
	r.mu.Unlock()
	r.SendToClient(client, "answer_submitted", map[string]interface{}{"is_correct": true, "player": client.Username, "country_name": correctAnswer, "country_code": targetCode, "points_earned": points})
	r.BroadcastMessage("score_update", map[string]interface{}{"username": client.Username, "score": score, "scores": scores, "round_id": epoch})
	r.BroadcastStateSnapshot()
	if end {
		go r.endRoundEpoch(epoch)
	}
}
func (r *Room) allActiveDecidedLocked() bool {
	count := 0
	for c := range r.Clients {
		if c.IsSpectator {
			continue
		}
		count++
		if !r.GameState.Answered[c.Username] {
			return false
		}
	}
	return count > 0
}

// HandleMapPaint processes country painting in WORLD_MAP mode.
func (r *Room) HandleMapPaint(client *Client, payload interface{}) {
	r.mu.Lock()
	if client.IsSpectator {
		r.mu.Unlock()
		return
	}

	if r.GameState.GameMode != "WORLD_MAP" || (client.Principal != "" && (!r.Clients[client] || r.roundEnding || !r.GameState.RoundActive || r.GameState.Status != "in_progress")) {
		r.mu.Unlock()
		return
	}

	data, _ := json.Marshal(payload)
	var paintData struct {
		CountryCode string `json:"country_code"`
	}
	json.Unmarshal(data, &paintData)

	input := strings.TrimSpace(paintData.CountryCode)
	if input == "" || len(input) > 128 {
		r.mu.Unlock()
		return
	}

	// Try to find country by name first
	countryCode, countryName := game.Data.FindCountryByName(input)
	if countryCode == "" {
		// If not found by name, try as code
		countryCode = strings.ToUpper(input)
		countryName = game.Data.GetCountryName(countryCode)
		// If still not found, reject
		if countryName == "" {
			r.mu.Unlock()
			r.SendToClient(client, "paint_rejected", map[string]interface{}{
				"error": "Country not found",
			})
			return
		}
	}

	// Check if already painted
	if _, painted := r.GameState.PaintedCountries[countryCode]; painted {
		r.mu.Unlock()
		r.SendToClient(client, "paint_rejected", map[string]interface{}{
			"error": "Country already painted",
		})
		return
	}

	// Paint country
	r.GameState.PaintedCountries[countryCode] = client.Username
	r.GameState.Scores[client.Username] += 10

	log.Printf("Player %s painted %s (%s) in room %s", client.Username, countryName, countryCode, r.ID)

	paintedCountries := cloneStringStringMap(r.GameState.PaintedCountries)
	playerColors := cloneStringStringMap(r.GameState.PlayerColors)
	scores := cloneStringIntMap(r.GameState.Scores)
	complete := len(paintedCountries) >= game.Data.GetTotalCountries() && game.Data.GetTotalCountries() > 0
	r.mu.Unlock()

	// Sync to Redis
	if redisClient.Client != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		redisClient.PaintCountry(ctx, r.ID, countryCode, client.Username)
	}

	// Broadcast paint event
	r.BroadcastMessage("country_painted", map[string]interface{}{
		"country_code":      countryCode,
		"country_name":      countryName,
		"player":            client.Username,
		"painted_countries": paintedCountries,
		"player_colors":     playerColors,
		"scores":            scores,
	})
	r.BroadcastStateSnapshot()
	if complete {
		r.EndGame()
	}
}
