package ws

import (
	"briworld/internal/game"
	"briworld/internal/party"
	"context"
	"log"
	"sync"
	"sync/atomic"
	"time"
)

// Room represents a game room where players compete in real-time.
// All state modifications are protected by mu (RWMutex).
type Room struct {
	ID                      string
	Clients                 map[*Client]bool
	Broadcast               chan []byte
	Register                chan *Client
	Unregister              chan *Client
	GameState               *game.State
	Owner                   string
	ownerTransferGeneration uint64
	ownerTransferTimer      *time.Timer
	memberships             map[string]string
	authenticatedUsers      map[string]string
	roundEpoch              uint64
	roundDeadline           time.Time
	snapshotVersion         atomic.Uint64
	recentChatIDs           []string
	partyEngine             party.Engine
	partyDeadline           time.Time
	partyVersion            uint64
	partyActionLimits       map[string]partyActionBucket
	roundEnding             bool
	mirrorOnce              sync.Once
	mirrorQueue             chan func(context.Context)
	mirrorDone              chan struct{}
	mirrorStarted           atomic.Bool
	mirrorDrops             atomic.Uint64
	chatLimits              map[string]partyActionBucket
	mu                      sync.RWMutex
	ctx                     context.Context
	cancel                  context.CancelFunc
	inactiveRoundCount      int
	isCleanedUp             bool
}

// NewRoom creates a new game room with the given ID.
func NewRoom(id string) *Room {
	ctx, cancel := context.WithCancel(context.Background())

	return &Room{
		ID:                 id,
		Clients:            make(map[*Client]bool),
		memberships:        make(map[string]string),
		authenticatedUsers: make(map[string]string),
		Broadcast:          make(chan []byte, 256),
		Register:           make(chan *Client, 16),
		Unregister:         make(chan *Client, 16),
		GameState:          game.NewState(),
		ctx:                ctx,
		cancel:             cancel,
		isCleanedUp:        false,
	}
}

// Run is the main event loop for the room.
// It handles client registration, unregistration, and message broadcasting.
// This runs in its own goroutine and should be started with go room.Run().
func (r *Room) Run() {
	defer func() {
		if rec := recover(); rec != nil {
			log.Printf("Room %s panic recovered: %v", r.ID, rec)
		}
	}()

	for {
		select {
		case client := <-r.Register:
			accepted := r.AddClient(client)
			if client.admission != nil {
				client.admission <- accepted
			}

		case client := <-r.Unregister:
			r.RemoveClient(client)

		case message := <-r.Broadcast:
			r.broadcastToClients(message)

		case <-r.ctx.Done():
			log.Printf("Room %s event loop stopped", r.ID)
			return
		}
	}
}

// broadcastToClients sends a message to all connected clients.
func (r *Room) broadcastToClients(message []byte) {
	r.mu.RLock()
	defer r.mu.RUnlock()

	for client := range r.Clients {
		if !client.safeSend(message) {
			// A client that misses a reliable event must reconnect for a fresh snapshot.
			if client.Conn != nil {
				client.Conn.Close()
			}
		}
	}
}
