package ws

import (
	"briworld/internal/domain"

	"encoding/json"
	"github.com/google/uuid"
	"log"
	"math"
	"regexp"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

// SetPlayerColor assigns a color to a player with duplicate prevention.
func (r *Room) SetPlayerColor(client *Client, payload interface{}) {
	data, _ := json.Marshal(payload)
	var colorData struct {
		Color string `json:"color"`
	}
	json.Unmarshal(data, &colorData)

	colorData.Color = strings.TrimSpace(colorData.Color)
	if colorData.Color == "" || len(colorData.Color) > 16 || (client.Principal != "" && !regexp.MustCompile(`^#[0-9A-Fa-f]{6}$`).MatchString(colorData.Color)) {
		r.SendToClient(client, "color_rejected", map[string]interface{}{
			"error": "Color is required",
		})
		return
	}

	r.mu.Lock()
	if client.Principal != "" && (!r.Clients[client] || client.IsSpectator || r.GameState.GameMode != "WORLD_MAP") {
		r.mu.Unlock()
		return
	}
	if client.Principal != "" && r.GameState.Status == domain.RoomInProgress && r.GameState.PlayerColors[client.Username] != "" && !strings.EqualFold(r.GameState.PlayerColors[client.Username], colorData.Color) {
		r.mu.Unlock()
		r.SendToClient(client, "color_rejected", map[string]interface{}{"error": "Your color is locked for this match"})
		return
	}
	for username, color := range r.GameState.PlayerColors {
		if username != client.Username && strings.EqualFold(color, colorData.Color) {
			active := false
			for c := range r.Clients {
				if !c.IsSpectator && c.Username == username {
					active = true
					break
				}
			}
			if !active && !(r.GameState.Status == domain.RoomInProgress && hasScore(r.GameState.Scores, username)) {
				delete(r.GameState.PlayerColors, username)
				continue
			}
			r.mu.Unlock()
			r.SendToClient(client, "color_rejected", map[string]interface{}{"error": "Color already taken", "color": colorData.Color})
			return
		}
	}
	r.GameState.PlayerColors[client.Username] = colorData.Color
	r.mu.Unlock()

	log.Printf("Player %s selected color %s in room %s", client.Username, colorData.Color, r.ID)
	r.BroadcastRoomUpdate()
	r.BroadcastStateSnapshot()
}

func (r *Room) SetMapMode(client *Client, payload interface{}) {
	data, _ := json.Marshal(payload)
	var mapModeData struct {
		Mode string `json:"mode"`
	}
	json.Unmarshal(data, &mapModeData)

	r.mu.Lock()
	if client.Principal != "" && (!r.Clients[client] || r.Owner != client.Username || mapModeData.Mode != "FREE") {
		r.mu.Unlock()
		return
	}
	r.GameState.MapMode = mapModeData.Mode
	r.mu.Unlock()

	r.BroadcastRoomUpdate()
	r.BroadcastStateSnapshot()
}

// Separate room-scoped chat budget survives a reconnect, so repeated display
// changes or rapid reconnects cannot bypass chat/reaction limits.
func (r *Room) allowChatLocked(c *Client, now time.Time) bool {
	key := c.Principal
	if key == "" {
		key = "internal:" + c.Username
	}
	if r.chatLimits == nil {
		r.chatLimits = map[string]partyActionBucket{}
	}
	// Reclaim disconnected old identities; never evict a current member's
	// bucket while it could still be used on a reconnect.
	if _, exists := r.chatLimits[key]; !exists && len(r.chatLimits) >= 48 {
		present := map[string]bool{}
		for name, p := range r.memberships {
			present[p] = true
			present["internal:"+name] = true
		}
		for identity, b := range r.chatLimits {
			if !present[identity] && now.Sub(b.Last) > 5*time.Second {
				delete(r.chatLimits, identity)
			}
		}
		if len(r.chatLimits) >= 48 {
			return false
		}
	}
	b, ok := r.chatLimits[key]
	if !ok {
		b = partyActionBucket{Tokens: 6, Last: now}
	}
	if elapsed := now.Sub(b.Last).Seconds(); elapsed > 0 {
		b.Tokens = math.Min(6, b.Tokens+2*elapsed)
		b.Last = now
	}
	if b.Tokens < 1 {
		r.chatLimits[key] = b
		return false
	}
	b.Tokens--
	r.chatLimits[key] = b
	return true
}
func (r *Room) HandleChatMessage(c *Client, payload interface{}) {
	r.mu.Lock()
	active := r.Clients[c] && !c.PermanentLeave
	allowed := active && r.allowChatLocked(c, time.Now())
	r.mu.Unlock()
	if !active {
		return
	}
	if !allowed {
		r.SendToClient(c, "chat_error", map[string]string{"message": "Slow down a little before sending more chat or reactions."})
		return
	}
	r.BroadcastChatMessage(c.Username, payload)
}
func validReactionEmoji(value string) bool {
	if len(value) == 0 || len(value) > 32 || !utf8.ValidString(value) {
		return false
	}
	found := false
	for _, r := range value {
		// User-facing emoji picker sends Unicode symbols, including compound
		// characters (variation selectors, ZWJ, modifiers, keycaps and flags).
		if unicode.IsSymbol(r) || r == 0x20e3 {
			found = true
			continue
		}
		if r == 0x200d || r == 0xfe0e || r == 0xfe0f || (r >= 0xe0020 && r <= 0xe007f) || r == '#' || r == '*' || (r >= '0' && r <= '9') {
			continue
		}
		return false
	}
	return found
}

// BroadcastChatMessage handles chat messages and emoji reactions.
func (r *Room) BroadcastChatMessage(username string, payload interface{}) {
	data, _ := json.Marshal(payload)
	var chat struct {
		Message string `json:"message"`
	}
	json.Unmarshal(data, &chat)

	if strings.TrimSpace(chat.Message) == "" || len(chat.Message) > 500 {
		return
	}
	// Check if this is a reaction (format: REACTION:messageId:emoji)
	if len(chat.Message) > 9 && chat.Message[:9] == "REACTION:" {
		r.handleEmojiReaction(username, chat.Message)
		return
	}

	// Regular chat message
	timestamp := time.Now().UnixMilli()
	messageID := uuid.NewString()
	r.mu.Lock()
	r.recentChatIDs = append(r.recentChatIDs, messageID)
	if len(r.recentChatIDs) > 200 {
		delete(r.GameState.MessageReactions, r.recentChatIDs[0])
		r.recentChatIDs = r.recentChatIDs[1:]
	}
	r.mu.Unlock()
	r.BroadcastMessage("chat_message", map[string]interface{}{
		"id":          messageID,
		"player_name": username,
		"message":     chat.Message,
		"timestamp":   timestamp,
	})

}

// handleEmojiReaction processes emoji reactions to messages.
func (r *Room) handleEmojiReaction(username, reactionStr string) {
	// Parse: REACTION:messageId:emoji
	parts := strings.Split(reactionStr, ":")
	if len(parts) != 3 {
		return
	}

	messageID := parts[1]
	emoji := parts[2]

	// Validate emoji
	if !validReactionEmoji(emoji) || len(messageID) > 80 {
		log.Printf("Invalid emoji format")
		return
	}

	r.mu.Lock()
	defer r.mu.Unlock()

	// Ignore reactions to nonexistent or expired messages so forged IDs cannot exhaust the cap.
	valid := false
	for _, id := range r.recentChatIDs {
		if id == messageID {
			valid = true
			break
		}
	}
	if !valid {
		return
	}
	// Initialize reactions map
	if r.GameState.MessageReactions == nil {
		r.GameState.MessageReactions = make(map[string]map[string][]string)
	}
	if r.GameState.MessageReactions[messageID] == nil {
		if len(r.GameState.MessageReactions) >= 200 {
			return
		}
		r.GameState.MessageReactions[messageID] = make(map[string][]string)
	}

	// Check if user already reacted with this emoji (toggle off)
	userReacted := false
	for i, user := range r.GameState.MessageReactions[messageID][emoji] {
		if user == username {
			// Remove reaction
			r.GameState.MessageReactions[messageID][emoji] = append(
				r.GameState.MessageReactions[messageID][emoji][:i],
				r.GameState.MessageReactions[messageID][emoji][i+1:]...,
			)

			// Clean up empty arrays
			if len(r.GameState.MessageReactions[messageID][emoji]) == 0 {
				delete(r.GameState.MessageReactions[messageID], emoji)
			}
			if len(r.GameState.MessageReactions[messageID]) == 0 {
				delete(r.GameState.MessageReactions, messageID)
			}

			userReacted = true
			break
		}
	}

	if !userReacted {
		// Check emoji cap: max 20 different emojis per message
		if len(r.GameState.MessageReactions[messageID]) >= 20 {
			log.Printf("Emoji cap reached for message %s (20 different emojis)", messageID)
			return
		}

		// Limit a single identity's emoji spread and the total contributor
		// list for each emoji even across room membership churn.
		ownCount := 0
		for _, users := range r.GameState.MessageReactions[messageID] {
			for _, user := range users {
				if user == username {
					ownCount++
					break
				}
			}
		}
		if ownCount >= 4 || len(r.GameState.MessageReactions[messageID][emoji]) >= 24 {
			return
		}
		// Add reaction
		r.GameState.MessageReactions[messageID][emoji] = append(
			r.GameState.MessageReactions[messageID][emoji],
			username,
		)
	}

	// Get current reactions
	reactions := r.GameState.MessageReactions[messageID]

	// Broadcast reaction update
	r.BroadcastMessage("message_reaction", map[string]interface{}{
		"message_id": messageID,
		"reactions":  reactions,
		"username":   username,
	})

	log.Printf("Reaction in room %s - %s reacted %s to message %s", r.ID, username, emoji, messageID)
}

// AcceptPromotion promotes a spectator to player.
func (r *Room) AcceptPromotion(client *Client) {
	r.mu.Lock()
	if !r.Clients[client] || !client.IsSpectator || client.WatchOnly {
		r.mu.Unlock()
		return
	}
	if r.GameState.RoomType == "SINGLE" || r.GameState.Status != domain.RoomWaiting {
		r.mu.Unlock()
		r.SendToClient(client, "promotion_rejected", map[string]interface{}{"error": "You can join as a player in the next lobby"})
		return
	}
	count := 0
	for c := range r.Clients {
		if !c.IsSpectator {
			count++
		}
	}
	if count >= getMaxPlayersForMode(r.GameState.GameMode) {
		r.mu.Unlock()
		r.SendToClient(client, "promotion_rejected", map[string]interface{}{"error": "No player slots available"})
		return
	}
	client.IsSpectator = false
	r.GameState.Scores[client.Username] = 0
	r.reconcileOwnerOnJoinLocked(client)
	r.mu.Unlock()
	r.SendToClient(client, "promotion_accepted", map[string]interface{}{"message": "You are now a player"})
	r.BroadcastRoomUpdate()
	r.BroadcastStateSnapshot()
}
func (r *Room) ToggleSpectator(client *Client) {
	r.mu.Lock()
	if !r.Clients[client] || client.IsSpectator || r.GameState.RoomType == "SINGLE" || r.GameState.Status != domain.RoomWaiting {
		r.mu.Unlock()
		return
	}
	// A waiting room must retain a playable owner. Refuse to turn the
	// last active player into a spectator.
	hasOtherPlayer := false
	for c := range r.Clients {
		if c != client && !c.IsSpectator {
			hasOtherPlayer = true
			break
		}
	}
	if !hasOtherPlayer {
		r.mu.Unlock()
		return
	}
	client.IsSpectator = true
	delete(r.GameState.Scores, client.Username)
	delete(r.GameState.CorrectRounds, client.Username)
	if r.Owner == client.Username {
		r.electOwnerLocked()
	}
	r.mu.Unlock()
	r.SendToClient(client, "toggle_accepted", map[string]interface{}{"message": "You are now a spectator"})
	r.BroadcastRoomUpdate()
	r.BroadcastStateSnapshot()
}
