package ws

import (
	"briworld/internal/game"
	"encoding/json"
	"fmt"
	"log"
)

func cloneStringIntMap(src map[string]int) map[string]int {
	if src == nil {
		return map[string]int{}
	}
	dst := make(map[string]int, len(src))
	for k, v := range src {
		dst[k] = v
	}
	return dst
}

func cloneStringStringMap(src map[string]string) map[string]string {
	if src == nil {
		return map[string]string{}
	}
	dst := make(map[string]string, len(src))
	for k, v := range src {
		dst[k] = v
	}
	return dst
}

func cloneStringBoolMap(src map[string]bool) map[string]bool {
	if src == nil {
		return map[string]bool{}
	}
	dst := make(map[string]bool, len(src))
	for k, v := range src {
		dst[k] = v
	}
	return dst
}

func (r *Room) BuildStatePayload() map[string]interface{} {
	r.mu.RLock()
	defer r.mu.RUnlock()

	players := make([]string, 0, len(r.Clients))
	playerAvatars := make(map[string]string)
	playerBanners := make(map[string]string)
	for client := range r.Clients {
		if client.IsSpectator {
			continue
		}
		players = append(players, client.Username)
		if client.AvatarURL != "" {
			playerAvatars[client.Username] = client.AvatarURL
		}
		if client.BannerURL != "" {
			playerBanners[client.Username] = client.BannerURL
		}
	}

	return map[string]interface{}{
		"status":            r.GameState.Status,
		"current_round":     r.GameState.CurrentRound,
		"total_rounds":      r.GameState.TotalRounds,
		"snapshot_version":  r.snapshotVersion.Add(1),
		"completed_rounds":  r.GameState.CompletedRounds,
		"correct_rounds":    cloneStringIntMap(r.GameState.CorrectRounds),
		"question":          r.publicQuestionLocked(),
		"round_id":          r.roundEpoch,
		"round_active":      r.GameState.RoundActive && !r.roundEnding,
		"scores":            cloneStringIntMap(r.GameState.Scores),
		"time_remaining":    r.GameState.TimeRemaining,
		"round_time_limit":  r.GameState.RoundTimeLimit,
		"game_mode":         r.GameState.GameMode,
		"room_type":         r.GameState.RoomType,
		"map_mode":          r.GameState.MapMode,
		"owner":             r.Owner,
		"players":           players,
		"current_count":     len(players),
		"player_colors":     cloneStringStringMap(r.GameState.PlayerColors),
		"player_avatars":    playerAvatars,
		"player_banners":    playerBanners,
		"painted_countries": cloneStringStringMap(r.GameState.PaintedCountries),
		"answered":          cloneStringBoolMap(r.GameState.Answered),
		"submitted":         cloneStringBoolMap(r.GameState.Submitted),
		"eliminated_players": cloneStringBoolMap(
			r.GameState.EliminatedPlayers,
		),
	}
}

func (r *Room) BroadcastStateSnapshot() {
	r.BroadcastMessage("state_snapshot", r.BuildStatePayload())
}

// BroadcastMessage sends a typed message to all clients in the room.
func (r *Room) BroadcastMessage(messageType string, payload interface{}) {
	msg := Message{
		Type:    messageType,
		Payload: payload,
	}

	data, err := json.Marshal(msg)
	if err != nil {
		log.Printf("Error marshaling broadcast message: %v", err)
		return
	}

	// Non-blocking send with timeout
	select {
	case r.Broadcast <- data:
	default:
		// Drop message if channel is full to prevent blocking
		// Do not keep clients running against silently lost reliable state.
		log.Printf("Broadcast channel full for room %s; reconnecting clients", r.ID)
		go r.disconnectSlowClients()
	}
}

// BroadcastRoomUpdate sends the current room state to all clients.
func (r *Room) BroadcastRoomUpdate() {
	r.mu.RLock()
	players := make([]string, 0, len(r.Clients))
	playerAvatars := make(map[string]string)
	playerBanners := make(map[string]string)
	for client := range r.Clients {
		if !client.IsSpectator {
			players = append(players, client.Username)
			if client.AvatarURL != "" {
				playerAvatars[client.Username] = client.AvatarURL
			}
			if client.BannerURL != "" {
				playerBanners[client.Username] = client.BannerURL
			}
		}
	}
	payload := map[string]interface{}{
		"players":          players,
		"current_count":    len(players),
		"status":           string(r.GameState.Status),
		"current_round":    r.GameState.CurrentRound,
		"total_rounds":     r.GameState.TotalRounds,
		"owner":            r.Owner,
		"game_mode":        r.GameState.GameMode,
		"room_type":        r.GameState.RoomType,
		"round_time_limit": r.GameState.RoundTimeLimit,
		"map_mode":         r.GameState.MapMode,
		"scores":           cloneStringIntMap(r.GameState.Scores),
		"player_colors":    cloneStringStringMap(r.GameState.PlayerColors),
		"player_avatars":   playerAvatars,
		"player_banners":   playerBanners,
	}
	r.mu.RUnlock()

	r.BroadcastMessage("room_update", payload)
}

// SendToClient sends a message to a specific client.
func (r *Room) SendToClient(client *Client, messageType string, payload interface{}) {
	msg := Message{
		Type:    messageType,
		Payload: payload,
	}

	data, err := json.Marshal(msg)
	if err != nil {
		log.Printf("Error marshaling client message: %v", err)
		return
	}

	if !client.safeSend(data) {
		if client.Conn != nil {
			client.Conn.Close()
		}
	}
}

// Public questions deliberately omit the solution and the identifying flag code.
func publicQuestion(q *game.Question) *game.Question {
	if q == nil {
		return nil
	}
	out := *q
	out.CountryName = ""
	out.CountryCode = ""
	out.FlagCode = ""
	out.Options = append([]string(nil), q.Options...)
	out.Neighbors = append([]string(nil), q.Neighbors...)
	return &out
}
func (r *Room) disconnectSlowClients() {
	r.mu.RLock()
	defer r.mu.RUnlock()
	for client := range r.Clients {
		if client.Conn != nil {
			client.Conn.Close()
		}
	}
}

func (r *Room) publicQuestionLocked() *game.Question {
	q := publicQuestion(r.GameState.Question)
	if q != nil && r.GameState.RoomType != "SINGLE" {
		q.Options = nil
	}
	if q != nil && r.GameState.Question.FlagCode != "" {
		q.FlagURL = fmt.Sprintf("/api/v2/ws/flag/%s/%d", r.ID, r.roundEpoch)
	}
	return q
}
