package ws

import (
	"briworld/internal/domain"
	"sync"
	"time"
)

func getMaxPlayersForMode(mode string) int {
	return 6
}

type Hub struct {
	rooms            map[string]*Room
	reservations     map[string]roomReservation
	register         chan *Client
	unregister       chan *Client
	mu               sync.RWMutex
	publicRoomsCache []map[string]interface{}
	lastCacheTime    int64
}

func NewHub() *Hub {
	return &Hub{
		rooms:        make(map[string]*Room),
		reservations: make(map[string]roomReservation),
		register:     make(chan *Client),
		unregister:   make(chan *Client),
	}
}

func (h *Hub) Run() {
	for {
		select {
		case client := <-h.register:
			h.mu.Lock()
			room := h.rooms[client.RoomID]
			if room != nil {
				room.AddClient(client)
			}
			h.mu.Unlock()

		case client := <-h.unregister:
			h.mu.Lock()
			room := h.rooms[client.RoomID]
			if room != nil {
				room.RemoveClient(client)
			}
			h.mu.Unlock()
		}
	}
}

type roomReservation struct {
	mode, kind string
	expires    time.Time
}

// The HTTP room-creation endpoint reserves a short-lived code without
// allocating a room, goroutines or state. A raw socket cannot invent rooms.
func (h *Hub) ReserveRoom(code, mode, kind string) bool {
	if !IsSupportedMode(mode, kind) || code == "" {
		return false
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	now := time.Now()
	for k, v := range h.reservations {
		if !now.Before(v.expires) {
			delete(h.reservations, k)
		}
	}
	if h.rooms[code] != nil || len(h.rooms)+len(h.reservations) >= 200 {
		return false
	}
	if _, exists := h.reservations[code]; exists {
		return false
	}
	h.reservations[code] = roomReservation{mode: mode, kind: kind, expires: now.Add(2 * time.Minute)}
	return true
}

// AdmitRoom consumes a reservation exactly once and never re-creates an
// expired or completed empty room from a stale link. Concurrent sockets
// resolve to the same room, with its server-reserved game mode and type.
func (h *Hub) AdmitRoom(code, mode, kind string, existingOnly bool) *Room {
	h.mu.Lock()
	defer h.mu.Unlock()
	if r := h.rooms[code]; r != nil {
		r.mu.RLock()
		valid := !r.isCleanedUp && r.GameState.Status != domain.RoomClosed && !(r.GameState.Status == domain.RoomCompleted && len(r.Clients) == 0) && r.GameState.GameMode == mode && r.GameState.RoomType == kind
		r.mu.RUnlock()
		if valid {
			return r
		}
		return nil
	}
	if existingOnly {
		return nil
	}
	res, ok := h.reservations[code]
	if !ok {
		return nil
	}
	if !time.Now().Before(res.expires) {
		delete(h.reservations, code)
		return nil
	}
	if res.mode != mode || res.kind != kind || len(h.rooms) >= 200 {
		return nil
	}
	delete(h.reservations, code)
	r := NewRoom(code)
	r.GameState.GameMode = mode
	r.GameState.RoomType = kind
	h.rooms[code] = r
	go r.Run()
	go r.ScheduleCleanup() // a failed first admission cannot strand a room
	return r
}

func (h *Hub) GetOrCreateRoom(roomCode string) *Room {
	h.mu.Lock()
	defer h.mu.Unlock()

	room, exists := h.rooms[roomCode]
	if !exists {
		if len(h.rooms) >= 200 {
			return nil
		}
		room = NewRoom(roomCode)
		h.rooms[roomCode] = room
		go room.Run()
	} else {
		room.mu.RLock()
		isClosed := room.GameState.Status == domain.RoomClosed || room.isCleanedUp
		isCompleted := room.GameState.Status == domain.RoomCompleted
		isEmpty := len(room.Clients) == 0
		room.mu.RUnlock()

		if isClosed {
			// Room was closed/cleaned up, reject reconnection
			return nil
		}

		// If room is completed and empty, allow reuse by creating new room
		if isCompleted && isEmpty {
			// Clean up old room
			room.cancel()
			delete(h.rooms, roomCode)
			// Create fresh room
			room = NewRoom(roomCode)
			h.rooms[roomCode] = room
			go room.Run()
		}
	}
	return room
}

func (h *Hub) RemoveRoom(roomCode string) {
	h.mu.Lock()
	defer h.mu.Unlock()
	delete(h.rooms, roomCode)
}

func (h *Hub) GetRoom(roomCode string) *Room {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return h.rooms[roomCode]
}

func (h *Hub) GetPublicRooms(gameMode string) []map[string]interface{} {
	h.mu.RLock()
	defer h.mu.RUnlock()

	publicRooms := make([]map[string]interface{}, 0, len(h.rooms)/2)
	for code, room := range h.rooms {
		room.mu.RLock()
		isWaiting := room.GameState.Status == domain.RoomWaiting
		isInProgress := room.GameState.Status == domain.RoomInProgress
		playerCount := 0
		for c := range room.Clients {
			if !c.IsSpectator {
				playerCount++
			}
		}

		if room.GameState.RoomType == "PUBLIC" &&
			(isWaiting || isInProgress) &&
			playerCount > 0 &&
			(isInProgress || playerCount < getMaxPlayersForMode(room.GameState.GameMode)) && len(room.Clients) < 12 &&
			!room.isCleanedUp &&
			(gameMode == "" || room.GameState.GameMode == gameMode) {
			maxPlayers := getMaxPlayersForMode(room.GameState.GameMode)
			publicRooms = append(publicRooms, map[string]interface{}{
				"id":         code,
				"host":       room.Owner,
				"players":    playerCount,
				"maxPlayers": maxPlayers,
				"mode":       room.GameState.GameMode,
				"status":     string(room.GameState.Status),
			})
		}
		room.mu.RUnlock()
	}
	return publicRooms
}

// Close existing sockets for this account after successful password recovery.
// Snapshot rooms first so no hub lock is held while closing room connections.
func (h *Hub) RevokeAccountConnections(id string) {
	if h == nil || id == "" {
		return
	}
	h.mu.RLock()
	rooms := make([]*Room, 0, len(h.rooms))
	for _, r := range h.rooms {
		rooms = append(rooms, r)
	}
	h.mu.RUnlock()
	for _, r := range rooms {
		r.mu.Lock()
		for c := range r.Clients {
			if c.UserID == id {
				c.PermanentLeave = true
				c.closeSend()
				if c.Conn != nil {
					c.Conn.Close()
				}
			}
		}
		r.mu.Unlock()
	}
}
