package ws

import (
	"briworld/internal/game"
	"encoding/json"
	"sync"
	"time"
)

// RoomStateManager manages persistent room states
type RoomStateManager struct {
	states map[string]*RoomStateSnapshot
	mu     sync.RWMutex
	ttl    time.Duration
}

// RoomStateSnapshot represents a saved room state
type RoomStateSnapshot struct {
	RoomCode      string            `json:"room_code"`
	GameState     *game.State       `json:"game_state"`
	Players       []string          `json:"players"`
	Owner         string            `json:"owner"`
	SessionToUser map[string]string `json:"session_to_user"`
	CreatedAt     time.Time         `json:"created_at"`
	LastActivity  time.Time         `json:"last_activity"`
}

var globalStateManager = &RoomStateManager{
	states: make(map[string]*RoomStateSnapshot),
	ttl:    30 * time.Minute,
}

func GetStateManager() *RoomStateManager {
	return globalStateManager
}

// SaveRoomState saves the current room state
func (rsm *RoomStateManager) SaveRoomState(room *Room) {
	rsm.mu.Lock()
	defer rsm.mu.Unlock()

	room.mu.RLock()
	players := make([]string, 0, len(room.Clients))
	sessionToUser := make(map[string]string)

	for client := range room.Clients {
		players = append(players, client.Username)
		if client.SessionID != "" {
			sessionToUser[client.SessionID] = client.Username
		}
	}

	// Deep copy game state
	gameStateCopy := cloneGameState(room.GameState)
	owner := room.Owner
	room.mu.RUnlock()

	snapshot := &RoomStateSnapshot{
		RoomCode:      room.ID,
		GameState:     gameStateCopy,
		Players:       players,
		Owner:         owner,
		SessionToUser: sessionToUser,
		CreatedAt:     time.Now(),
		LastActivity:  time.Now(),
	}

	rsm.states[room.ID] = snapshot
}

// GetRoomState retrieves a saved room state
func (rsm *RoomStateManager) GetRoomState(roomCode string) *RoomStateSnapshot {
	rsm.mu.RLock()
	defer rsm.mu.RUnlock()

	snapshot, exists := rsm.states[roomCode]
	if !exists {
		return nil
	}

	// Check if expired
	if time.Since(snapshot.LastActivity) > rsm.ttl {
		return nil
	}

	return cloneRoomSnapshot(snapshot)
}

// UpdateActivity updates the last activity time
func (rsm *RoomStateManager) UpdateActivity(roomCode string) {
	rsm.mu.Lock()
	defer rsm.mu.Unlock()

	if snapshot, exists := rsm.states[roomCode]; exists {
		snapshot.LastActivity = time.Now()
	}
}

// DeleteRoomState removes a room state
func (rsm *RoomStateManager) DeleteRoomState(roomCode string) {
	rsm.mu.Lock()
	defer rsm.mu.Unlock()

	delete(rsm.states, roomCode)
}

// RemoveSessionFromRoom clears permanent-leave sessions from reconnect tracking.
func (rsm *RoomStateManager) RemoveSessionFromRoom(roomCode, sessionID, username string) {
	rsm.mu.Lock()
	defer rsm.mu.Unlock()

	snapshot, exists := rsm.states[roomCode]
	if !exists {
		return
	}

	if sessionID != "" {
		delete(snapshot.SessionToUser, sessionID)
	}

	if username == "" {
		return
	}

	filteredPlayers := snapshot.Players[:0]
	for _, player := range snapshot.Players {
		if player != username {
			filteredPlayers = append(filteredPlayers, player)
		}
	}
	snapshot.Players = filteredPlayers
	snapshot.LastActivity = time.Now()
}

// CleanupExpiredStates removes expired room states
func (rsm *RoomStateManager) CleanupExpiredStates() {
	rsm.mu.Lock()
	defer rsm.mu.Unlock()

	now := time.Now()
	for roomCode, snapshot := range rsm.states {
		if now.Sub(snapshot.LastActivity) > rsm.ttl {
			delete(rsm.states, roomCode)
		}
	}
}

// CheckSessionInRoom checks if a session is already in a room
func (rsm *RoomStateManager) CheckSessionInRoom(roomCode, sessionID string) (bool, string) {
	rsm.mu.RLock()
	defer rsm.mu.RUnlock()

	snapshot, exists := rsm.states[roomCode]
	if !exists {
		return false, ""
	}

	username, found := snapshot.SessionToUser[sessionID]
	return found, username
}

// RestoreRoomState restores a room from snapshot
func (r *Room) RestoreFromSnapshot(snapshot *RoomStateSnapshot) {
	r.mu.Lock()
	defer r.mu.Unlock()

	// Restore game state
	if snapshot.GameState != nil {
		r.GameState = cloneGameState(snapshot.GameState)
	}

	// Restore owner
	r.Owner = snapshot.Owner
}

// SerializeState converts room state to JSON
func (rsm *RoomStateManager) SerializeState(roomCode string) ([]byte, error) {
	rsm.mu.RLock()
	defer rsm.mu.RUnlock()

	snapshot, exists := rsm.states[roomCode]
	if !exists {
		return nil, nil
	}

	return json.Marshal(snapshot)
}

// Start periodic cleanup
func (rsm *RoomStateManager) StartCleanup() {
	go func() {
		ticker := time.NewTicker(5 * time.Minute)
		defer ticker.Stop()

		for range ticker.C {
			rsm.CleanupExpiredStates()
		}
	}()
}

// Keep snapshots independent of the mutable room, including nested question and
// reaction data. New counters must not be shared across saved/live state.
func cloneGameState(src *game.State) *game.State {
	if src == nil {
		return nil
	}
	dst := *src
	dst.Scores = cloneStringIntMap(src.Scores)
	dst.CorrectRounds = cloneStringIntMap(src.CorrectRounds)
	dst.Answered = cloneStringBoolMap(src.Answered)
	dst.Submitted = cloneStringBoolMap(src.Submitted)
	dst.UsedCountries = cloneStringBoolMap(src.UsedCountries)
	dst.PaintedCountries = cloneStringStringMap(src.PaintedCountries)
	dst.PlayerColors = cloneStringStringMap(src.PlayerColors)
	dst.Teams = cloneStringStringMap(src.Teams)
	dst.EliminatedPlayers = cloneStringBoolMap(src.EliminatedPlayers)
	dst.MessageReactions = make(map[string]map[string][]string, len(src.MessageReactions))
	for id, reactions := range src.MessageReactions {
		dst.MessageReactions[id] = make(map[string][]string, len(reactions))
		for emoji, players := range reactions {
			dst.MessageReactions[id][emoji] = append([]string(nil), players...)
		}
	}
	if src.Question != nil {
		q := *src.Question
		q.Neighbors = append([]string(nil), q.Neighbors...)
		q.Options = append([]string(nil), q.Options...)
		if q.Hints != nil {
			hints := *q.Hints
			q.Hints = &hints
		}
		dst.Question = &q
	}
	return &dst
}

func cloneRoomSnapshot(src *RoomStateSnapshot) *RoomStateSnapshot {
	dst := *src
	dst.GameState = cloneGameState(src.GameState)
	dst.Players = append([]string(nil), src.Players...)
	dst.SessionToUser = cloneStringStringMap(src.SessionToUser)
	return &dst
}
