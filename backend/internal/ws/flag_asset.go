package ws

// A bounded, same-origin image proxy avoids publishing the country code as the
// flag image path. It only accesses a fixed public CDN and validates image type.
// Image recognition itself cannot be prevented in a geography game.
import (
	"bytes"
	"fmt"
	"github.com/gofiber/fiber/v2"
	"io"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
)

const maxFlagBytes = 128 << 10

var flagCodePattern = regexp.MustCompile(`^[a-z]{2}$`)
var flagHTTP = &http.Client{Timeout: 5 * time.Second, CheckRedirect: func(req *http.Request, via []*http.Request) error { return http.ErrUseLastResponse }}
var flagCache = struct {
	sync.Mutex
	data map[string][]byte
}{data: make(map[string][]byte)}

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
	flagCache.Lock()
	data := flagCache.data[code]
	flagCache.Unlock()
	if data == nil {
		resp, err := flagHTTP.Get(fmt.Sprintf("https://flagcdn.com/w320/%s.png", code))
		if err != nil {
			return c.SendStatus(502)
		}
		defer resp.Body.Close()
		if resp.StatusCode != http.StatusOK {
			return c.SendStatus(502)
		}
		data, err = io.ReadAll(io.LimitReader(resp.Body, maxFlagBytes+1))
		if err != nil || len(data) > maxFlagBytes || !bytes.HasPrefix(data, []byte{137, 80, 78, 71, 13, 10, 26, 10}) {
			return c.SendStatus(502)
		}
		flagCache.Lock()
		if len(flagCache.data) >= 64 {
			for key := range flagCache.data {
				delete(flagCache.data, key)
				break
			}
		}
		flagCache.data[code] = data
		flagCache.Unlock()
	}
	c.Set("Content-Type", "image/png")
	c.Set("Cache-Control", "private, no-store")
	c.Set("X-Content-Type-Options", "nosniff")
	return c.Send(data)
}
