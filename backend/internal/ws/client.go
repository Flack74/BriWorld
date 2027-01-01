package ws

import (
	"briworld/internal/domain"
	"context"
	"sync"
	"time"

	"github.com/fasthttp/websocket"
)

type Client struct {
	ID                  string
	Username            string
	SessionID           string
	Principal           string
	UserID              string
	ExpiresAt           time.Time
	rateStart           time.Time
	rateCount           int
	RoomID              string
	Conn                *websocket.Conn
	Send                chan []byte
	admission           chan bool
	Room                *Room
	RoundsCount         int
	GameMode            string
	RoomType            string
	IsGuest             bool
	IsSpectator         bool
	WatchOnly           bool
	AvatarURL           string
	BannerURL           string
	TimeoutSeconds      int
	Role                domain.ClientRole
	State               domain.ClientState
	PermanentLeave      bool
	DisconnectedAt      time.Time
	ReconnectCancelFunc context.CancelFunc
	sendMu              sync.Mutex
	sendClosed          bool
	writeMu             sync.Mutex
}

type Message struct {
	Type    string `json:"type"`
	Payload any    `json:"payload"`
}

func (c *Client) safeSend(data []byte) bool {
	c.sendMu.Lock()
	defer c.sendMu.Unlock()
	if c.sendClosed {
		return false
	}
	select {
	case c.Send <- data:
		return true
	default:
		return false
	}
}
func (c *Client) closeSend() {
	c.sendMu.Lock()
	defer c.sendMu.Unlock()
	if !c.sendClosed {
		c.sendClosed = true
		close(c.Send)
	}
}
