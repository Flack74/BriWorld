package ws

import (
	"log"
	"time"
)

// HandleMessage routes incoming WebSocket messages to appropriate handlers.
func (r *Room) HandleMessage(client *Client, msg *Message) {
	r.mu.RLock()
	active := r.Clients[client] && !client.PermanentLeave
	spectator := client.IsSpectator
	owner := r.Owner == client.Username
	r.mu.RUnlock()
	if !active || (!client.ExpiresAt.IsZero() && time.Now().After(client.ExpiresAt)) {
		return
	}
	switch msg.Type {
	case "start_game":
		if owner && !spectator {
			r.StartGame(client.Username)
		}

	case "party_action":
		if !spectator {
			r.HandlePartyAction(client, msg.Payload)
		}

	case "submit_answer":
		if !spectator && !IsPartyMode(client.GameMode) {
			r.HandleAnswer(client, msg.Payload)
		}

	case "paint_country":
		if !spectator && client.GameMode == "WORLD_MAP" {
			r.HandleMapPaint(client, msg.Payload)
		}

	case "set_map_mode":
		if owner && !spectator {
			r.SetMapMode(client, msg.Payload)
		}

	case "set_color":
		if !spectator {
			r.SetPlayerColor(client, msg.Payload)
		}

	case "chat_message":
		r.BroadcastChatMessage(client.Username, msg.Payload)

	case "restart_game":
		if owner && !spectator {
			r.RestartGame(client.Username)
		}

	case "leave_room":
		// Player explicitly leaving - remove immediately and suppress reconnect.
		r.mu.Lock()
		client.PermanentLeave = true
		r.mu.Unlock()
		select {
		case r.Unregister <- client:
		case <-r.ctx.Done():
		}

	case "close_room":
		if owner && !spectator {
			r.CloseRoom(client.Username)
		}

	case "accept_promotion":
		r.AcceptPromotion(client)
	case "toggle_spectator":
		r.ToggleSpectator(client)
	default:
		log.Printf("Unknown message type: %s from %s", msg.Type, client.Username)
	}
}
