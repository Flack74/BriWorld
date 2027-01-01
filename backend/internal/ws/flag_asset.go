package ws

// Public-domain SVG flags are rasterized, stripped of metadata, and bundled
// server-side. The opaque round URL does not send ISO country codes to players.
// No third-party CDN or network round trip is needed in the middle of a quiz.
import (
	"embed"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"regexp"
	"strconv"
	"strings"
	"sync"

	"github.com/gofiber/fiber/v2"
)

//go:embed flagpack/*.json
var packedFlags embed.FS

const maxFlagBytes = 128 << 10

var flagCodePattern = regexp.MustCompile(`^[a-z]{2}$`)
var flagOnce sync.Once
var flagData map[string]string
var flagLoadError error

func loadFlagPack() {
	flagData = make(map[string]string)
	entries, err := packedFlags.ReadDir("flagpack")
	if err != nil {
		flagLoadError = err
		return
	}
	for _, entry := range entries {
		b, err := packedFlags.ReadFile("flagpack/" + entry.Name())
		if err != nil {
			flagLoadError = err
			return
		}
		var part map[string]string
		if err = json.Unmarshal(b, &part); err != nil {
			flagLoadError = err
			return
		}
		for code, data := range part {
			if !flagCodePattern.MatchString(code) || flagData[code] != "" {
				flagLoadError = fmt.Errorf("invalid flag pack")
				return
			}
			flagData[code] = data
		}
	}
}

func roundFlagBytes(code string) ([]byte, error) {
	flagOnce.Do(loadFlagPack)
	if flagLoadError != nil {
		return nil, flagLoadError
	}
	data, err := base64.StdEncoding.DecodeString(flagData[code])
	if err != nil || len(data) < 8 || len(data) > maxFlagBytes || string(data[:8]) != "\x89PNG\r\n\x1a\n" {
		return nil, fmt.Errorf("flag unavailable")
	}
	return data, nil
}

func ServeRoundFlag(c *fiber.Ctx) error {
	room := GlobalHub.GetRoom(c.Params("room"))
	if room == nil {
		return c.SendStatus(404)
	}
	epoch, err := strconv.ParseUint(c.Params("round"), 10, 64)
	if err != nil {
		return c.SendStatus(404)
	}
	room.mu.RLock()
	code := ""
	if room.roundEpoch == epoch && room.GameState.Question != nil {
		code = strings.ToLower(room.GameState.Question.FlagCode)
	}
	room.mu.RUnlock()
	if !flagCodePattern.MatchString(code) {
		return c.SendStatus(404)
	}
	data, err := roundFlagBytes(code)
	if err != nil {
		return c.SendStatus(404)
	}
	c.Set("Content-Type", "image/png")
	c.Set("Cache-Control", "private, no-store")
	c.Set("X-Content-Type-Options", "nosniff")
	return c.Send(data)
}
