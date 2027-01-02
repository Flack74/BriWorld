package ws

import (
	"briworld/internal/domain"
	redisClient "briworld/internal/redis"
	"context"
	"github.com/fasthttp/websocket"
	"log"
	"strings"
	"time"
)

// AddClient adds a new client to the room or handles reconnection.
func (r *Room) AddClient(client *Client) bool {
	r.mu.Lock()
	if r.isCleanedUp || r.GameState.Status == domain.RoomClosed || r.ctx.Err() != nil {
		r.mu.Unlock()
		r.SendToClient(client, "room_expired", map[string]interface{}{"message": "This room has expired"})
		client.closeSend()
		return false
	}
	// A finished room can survive a transient disconnect during the cleanup
	// grace period, but only its existing participants can recover it.
	if r.GameState.Status == domain.RoomCompleted && len(r.Clients) == 0 && !hasScore(r.GameState.Scores, client.Username) {
		r.mu.Unlock()
		r.SendToClient(client, "room_expired", map[string]interface{}{"message": "This match has finished"})
		client.closeSend()
		return false
	}
	if client.WatchOnly && (r.GameState.RoomType != "PUBLIC" || r.GameState.Status != domain.RoomInProgress || r.Owner == "") {
		r.mu.Unlock()
		r.SendToClient(client, "room_expired", map[string]interface{}{"message": "That public match is no longer live"})
		client.closeSend()
		return false
	}
	isFirstClient := len(r.memberships) == 0
	for display, bound := range r.memberships {
		if strings.EqualFold(display, client.Username) && display != client.Username && bound != client.Principal {
			r.mu.Unlock()
			r.SendToClient(client, "session_collision", map[string]interface{}{"message": "That display name is already in use"})
			client.closeSend()
			return false
		}
	}
	principal := client.Principal
	if principal == "" {
		principal = "internal:" + client.Username
	} // only direct unit-level calls bypass authenticated handshake
	// One stable account identity may occupy only one place in a match,
	// even if its display name changed from a second tab or device.
	for display, bound := range r.memberships {
		if bound == principal && display != client.Username {
			r.mu.Unlock()
			r.SendToClient(client, "session_collision", map[string]interface{}{"message": "Your account already joined this room under another name. Return to the lobby."})
			client.closeSend()
			return false
		}
	}
	if bound, ok := r.memberships[client.Username]; ok && bound != principal {
		r.mu.Unlock()
		r.SendToClient(client, "session_collision", map[string]interface{}{"message": "Username already belongs to another session in this room"})
		client.closeSend()
		return false
	}
	if r.GameState.RoomType == "SINGLE" && r.Owner != "" && r.Owner != client.Username {
		r.mu.Unlock()
		r.SendToClient(client, "room_full", map[string]interface{}{"message": "This single-player room is private"})
		client.closeSend()
		return false
	}
	// A previously known name does not bypass the physical socket cap.
	// Replacing its existing socket costs no new slot; an admitted player
	// reconnecting mid-game can reclaim a slot held by a spectator.
	if len(r.Clients) >= 12 {
		liveReplacement := false
		var spectator *Client
		for connected := range r.Clients {
			if connected.Username == client.Username {
				liveReplacement = true
			}
			if connected.IsSpectator && connected.Username != r.Owner {
				spectator = connected
			}
		}
		rosterReconnect := r.memberships[client.Username] != "" &&
			(r.GameState.Status == domain.RoomInProgress || r.GameState.Status == domain.RoomCompleted) &&
			hasScore(r.GameState.Scores, client.Username)
		if !liveReplacement && rosterReconnect && spectator != nil {
			delete(r.Clients, spectator)
			spectator.closeSend()
			if spectator.Conn != nil {
				spectator.Conn.Close()
			}
		} else if !liveReplacement {
			r.mu.Unlock()
			r.SendToClient(client, "room_full", map[string]interface{}{"message": "Room is full"})
			client.closeSend()
			return false
		}
	}
	if len(r.memberships) >= 24 && r.memberships[client.Username] == "" {
		r.mu.Unlock()
		r.SendToClient(client, "room_full", map[string]interface{}{"message": "Room is full"})
		client.closeSend()
		return false
	}
	r.memberships[client.Username] = principal
	if client.UserID != "" {
		r.authenticatedUsers[client.Username] = client.UserID
	}

	// Check for existing client (reconnection scenario)
	var existingClient *Client
	for c := range r.Clients {
		if c.Username == client.Username {
			existingClient = c
			break
		}
	}

	if existingClient != nil {
		// Reconnection: close old connection and replace
		log.Printf("Player %s reconnecting to room %s", client.Username, r.ID)

		if existingClient.ReconnectCancelFunc != nil {
			existingClient.ReconnectCancelFunc()
		}

		if existingClient.Conn != nil {
			// Send a bounded control frame before closing its outgoing queue.
			// Duplicate browser tabs must not steal the slot back by retrying.
			_ = existingClient.Conn.WriteControl(websocket.CloseMessage, websocket.FormatCloseMessage(4001, "Session replaced on another tab or device"), time.Now().Add(100*time.Millisecond))
			_ = existingClient.Conn.Close()
		}
		existingClient.closeSend()

		delete(r.Clients, existingClient)
	}

	// Check mode-specific active capacity; spectators do not use player slots.
	playerCount := 0
	for c := range r.Clients {
		if !c.IsSpectator {
			playerCount++
		}
	}

	if existingClient != nil {
		client.IsSpectator = existingClient.IsSpectator
	} else if playerCount >= getMaxPlayersForMode(r.GameState.GameMode) || (client.WatchOnly && !hasScore(r.GameState.Scores, client.Username)) || (r.GameState.RoomType == "SINGLE" && r.Owner != "" && r.Owner != client.Username) || ((r.GameState.Status == domain.RoomInProgress || r.GameState.Status == domain.RoomCompleted) && r.GameState.RoomType != "SINGLE" && !hasScore(r.GameState.Scores, client.Username)) {
		// Room is full - add as spectator
		client.IsSpectator = true
		log.Printf("Player %s joined room %s as SPECTATOR (room full: %d/%d players)",
			client.Username, r.ID, playerCount, getMaxPlayersForMode(r.GameState.GameMode))
	} else {
		client.IsSpectator = false
	}

	// Add new client
	r.Clients[client] = true
	client.Room = r

	// Keep the owner during the arena handoff, but repair a spectator-only
	// owner as soon as an admitted active player joins.
	r.reconcileOwnerOnJoinLocked(client)

	// Initialize player score only for non-spectators
	if !client.IsSpectator {
		if _, exists := r.GameState.Scores[client.Username]; !exists {
			r.GameState.Scores[client.Username] = 0
		}
	}

	// Set game mode and room type from first client
	if isFirstClient {
		r.GameState.GameMode = client.GameMode
		r.GameState.RoomType = client.RoomType
		r.GameState.TotalRounds = client.RoundsCount
		if client.TimeoutSeconds > 0 {
			r.GameState.RoundTimeLimit = client.TimeoutSeconds
		}
		r.GameState.TimeRemaining = r.GameState.RoundTimeLimit
	} else {
		// Joining existing room - inherit settings
		client.RoundsCount = r.GameState.TotalRounds
		client.TimeoutSeconds = r.GameState.RoundTimeLimit
	}

	// Build room_joined payload while still holding the lock
	players := make([]string, 0, len(r.Clients))
	playerAvatars := make(map[string]string)
	playerBanners := make(map[string]string)
	for c := range r.Clients {
		if !c.IsSpectator {
			players = append(players, c.Username)
			if c.AvatarURL != "" {
				playerAvatars[c.Username] = c.AvatarURL
			}
			if c.BannerURL != "" {
				playerBanners[c.Username] = c.BannerURL
			}
		}
	}

	joinedPayload := map[string]interface{}{
		"players":           players,
		"current_count":     len(players),
		"max_players":       getMaxPlayersForMode(r.GameState.GameMode),
		"min_players":       minPlayersForMode(r.GameState.GameMode, r.GameState.RoomType),
		"status":            string(r.GameState.Status),
		"current_round":     r.GameState.CurrentRound,
		"total_rounds":      r.GameState.TotalRounds,
		"snapshot_version":  r.snapshotVersion.Add(1),
		"completed_rounds":  r.GameState.CompletedRounds,
		"correct_rounds":    cloneStringIntMap(r.GameState.CorrectRounds),
		"question":          r.publicQuestionLocked(),
		"answered":          cloneStringBoolMap(r.GameState.Answered),
		"submitted":         cloneStringBoolMap(r.GameState.Submitted),
		"round_active":      r.GameState.RoundActive && !r.roundEnding,
		"round_id":          r.roundEpoch,
		"scores":            cloneStringIntMap(r.GameState.Scores),
		"time_remaining":    r.GameState.TimeRemaining,
		"round_time_limit":  r.GameState.RoundTimeLimit,
		"owner":             r.Owner,
		"game_mode":         r.GameState.GameMode,
		"room_type":         r.GameState.RoomType,
		"map_mode":          r.GameState.MapMode,
		"painted_countries": cloneStringStringMap(r.GameState.PaintedCountries),
		"player_colors":     cloneStringStringMap(r.GameState.PlayerColors),
		"player_avatars":    playerAvatars,
		"player_banners":    playerBanners,
		"is_owner":          r.Owner == client.Username,
	}

	shouldAutoStart := r.GameState.RoomType == "SINGLE" && r.GameState.Status == domain.RoomWaiting && r.Owner == client.Username
	roomID := r.ID

	log.Printf("Player %s joined room %s (total: %d players, %d spectators)",
		client.Username, r.ID, len(players), len(r.Clients)-len(players))

	// Release lock BEFORE calling BroadcastRoomUpdate (which acquires RLock)
	r.mu.Unlock()

	// Sync to Redis
	if redisClient.Client != nil {
		username := client.Username
		r.queueMirror(func(ctx context.Context) {
			_ = redisClient.AddPlayer(ctx, roomID, username)
			redisClient.UpdateRoomActivity(ctx, roomID)
		})
	}

	// Send room_joined to the connecting client
	r.SendToClient(client, "room_joined", joinedPayload)
	r.SendToClient(client, "state_snapshot", r.BuildStatePayload())
	r.sendPartyOnJoin(client)

	// For SINGLE player rooms, use the same authoritative start transition.
	if shouldAutoStart {
		r.StartGame(client.Username)
	}

	// Broadcast room update to all clients
	r.BroadcastRoomUpdate()
	r.BroadcastStateSnapshot()
	return true
}

// RemoveClient removes a client from the room.
func (r *Room) RemoveClient(client *Client) {
	r.mu.Lock()

	if _, exists := r.Clients[client]; !exists {
		r.mu.Unlock()
		return
	}

	delete(r.Clients, client)
	client.closeSend()

	log.Printf("Player %s left room %s (remaining: %d players)",
		client.Username, r.ID, len(r.Clients))

	// A match result belongs to the whole room, not to a player's socket.
	// Keep the admitted identity, score, lock and map claims until rematch.
	// Otherwise leaving removes a rival's result and can change the winner.
	keepMatchResult := (r.GameState.Status == domain.RoomInProgress || r.GameState.Status == domain.RoomCompleted) && hasScore(r.GameState.Scores, client.Username)
	if client.PermanentLeave && !keepMatchResult {
		delete(r.memberships, client.Username)
		delete(r.authenticatedUsers, client.Username)
		delete(r.GameState.Scores, client.Username)
		delete(r.GameState.CorrectRounds, client.Username)
		delete(r.GameState.Answered, client.Username)
		delete(r.GameState.Submitted, client.Username)
		delete(r.GameState.PlayerColors, client.Username)
		delete(r.GameState.EliminatedPlayers, client.Username)
		delete(r.GameState.Teams, client.Username)
		for countryCode, paintedBy := range r.GameState.PaintedCountries {
			if paintedBy == client.Username {
				delete(r.GameState.PaintedCountries, countryCode)
			}
		}

	}

	// Explicit departures hand the room over immediately. A bound host
	// also gets a short reconnect grace in the lobby, not only the arena.
	if r.Owner == client.Username && len(r.Clients) > 0 {
		if !client.PermanentLeave && r.memberships[client.Username] != "" && !client.IsSpectator {
			r.scheduleOwnerTransferLocked(client.Username)
		} else {
			r.electOwnerLocked()
		}
	} else if len(r.Clients) == 0 {
		r.cancelOwnerTransferLocked()
	}

	// Promote first spectator to player if a player left
	if !client.IsSpectator && r.GameState.Status == domain.RoomWaiting {
		for c := range r.Clients {
			if c.IsSpectator && !c.WatchOnly {
				// Send promotion offer to spectator
				r.SendToClient(c, "promotion_offer", map[string]interface{}{
					"message": "A player slot is available. Join as a player?",
				})
				log.Printf("Promotion offer sent to spectator %s in room %s", c.Username, r.ID)
				break
			}
		}
	}

	// Check if room is empty
	isEmpty := len(r.Clients) == 0
	shouldCleanup := false
	if isEmpty {
		if client.PermanentLeave {
			r.GameState.Status = domain.RoomClosed
			r.GameState.RoundActive = false
			r.isCleanedUp = true
			log.Printf("Room %s is empty after explicit leave, cleaning up immediately", r.ID)
		} else {
			// Start 90-second inactivity timer
			r.inactiveRoundCount++
			log.Printf("Room %s is empty, starting 90s cleanup timer", r.ID)
		}
		shouldCleanup = true
	} else {
		r.inactiveRoundCount++
	}

	immediateCleanup := isEmpty && client.PermanentLeave
	roomID := r.ID
	removeColor := client.PermanentLeave && !keepMatchResult
	username := client.Username

	// Release lock before external calls
	r.mu.Unlock()

	if redisClient.Client != nil {
		r.queueMirror(func(ctx context.Context) {
			_ = redisClient.RemovePlayer(ctx, roomID, username)
			if removeColor {
				_ = redisClient.RemovePlayerColor(ctx, roomID, username)
			}
		})
	}
	if shouldCleanup {
		if immediateCleanup {
			r.cancel()
			r.cleanupRoomResources()
		} else {
			go r.ScheduleCleanup()
		}
	} else if !isEmpty {
		r.BroadcastRoomUpdate()
		r.BroadcastStateSnapshot()
	}
}

func hasScore(scores map[string]int, name string) bool { _, ok := scores[name]; return ok }
