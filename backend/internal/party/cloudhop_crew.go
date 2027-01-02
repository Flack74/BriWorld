package party

import (
	"crypto/sha256"
	"errors"
	"fmt"
	"math/rand"
	"strings"
	"time"
)

// Cloudhop uses an intentionally tiny deterministic integer simulation. Every
// submitted run is replayed by the server from its immutable seeded course;
// the client never submits a score, position, finish time, or checkpoint.
const (
	hopMaxTicks = 1800
	hopHz       = 60
	hopRounds   = 3
	hopLeft     = 1
	hopRight    = 2
	hopJump     = 4
	hopDash     = 8
	hopAlphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
)

// The main path is deliberately accessible. Optional high trails and moving
// ferries are only for bonus rewards; nobody needs a precision jump to finish.
type hopPlatform struct {
	X          int    `json:"x"`
	Y          int    `json:"y"`
	Width      int    `json:"width"`
	Kind       string `json:"kind"`
	Checkpoint bool   `json:"checkpoint"`
	Gate       int    `json:"gate,omitempty"`
	Drift      int    `json:"drift,omitempty"`
	Period     int    `json:"period,omitempty"`
	Offset     int    `json:"offset,omitempty"`
}
type hopStar struct {
	X      int    `json:"x"`
	Y      int    `json:"y"`
	Value  int    `json:"value"`
	Kind   string `json:"kind"`
	Anchor int    `json:"anchor,omitempty"` // 1-based moving platform index; zero = static
}
type hopCourse struct {
	Name      string        `json:"name"`
	Theme     string        `json:"theme"`
	Routes    []string      `json:"routes"`
	Platforms []hopPlatform `json:"platforms"`
	Stars     []hopStar     `json:"stars"`
	Length    int           `json:"length"`
	FinishX   int           `json:"finishX"`
}
type hopRunner struct {
	x, y, vx, vy, tick, cp, checkpointCount, coyote, buffer, dash int
	deaths, prev, groundIndex, facing, jumpAge, dashDirection     int
	rewardPoints, combo, bestCombo, lastCoinTick, gems            int
	ground, canDash, finish                                       bool
	stars                                                         uint32
}
type hopResult struct {
	Player      string `json:"player"`
	Ticks       int    `json:"ticks"`
	Checkpoints int    `json:"checkpoints"`
	Stars       int    `json:"stars"`
	Gems        int    `json:"gems"`
	Combo       int    `json:"combo"`
	Rewards     int    `json:"rewards"`
	Deaths      int    `json:"deaths"`
	Finished    bool   `json:"finished"`
	Points      int    `json:"points"`
	Abstained   bool   `json:"abstained"`
}

type hopPattern struct {
	name                string
	gaps, widths, lifts [4]int
	spring, wind        int
}

// Chunk designs create a readable rhythm (approach, challenge, recovery),
// rather than 13 independent random gaps. The server chooses/order/varies
// chunks from a seed, so retries share one route and new games differ.
var hopPatterns = []hopPattern{
	{"Meadow trail", [4]int{47, 66, 82, 55}, [4]int{255, 198, 238, 240}, [4]int{0, -12, 8, 0}, -1, -1},
	{"Stairway", [4]int{55, 66, 70, 52}, [4]int{230, 185, 205, 240}, [4]int{-24, -24, 18, 0}, 1, -1},
	{"Wind run", [4]int{49, 84, 102, 62}, [4]int{240, 245, 175, 240}, [4]int{12, -14, 10, 0}, -1, 1},
	{"Stepping stones", [4]int{65, 52, 68, 54}, [4]int{182, 160, 205, 240}, [4]int{14, -20, 10, 0}, -1, -1},
	{"Spring garden", [4]int{52, 83, 75, 58}, [4]int{245, 225, 205, 240}, [4]int{-12, -8, 20, 0}, 0, -1},
	{"High breeze", [4]int{58, 76, 92, 54}, [4]int{230, 195, 230, 240}, [4]int{-18, -16, 14, 0}, 1, 2},
}

func hopCourseFor(seed int64, round int) hopCourse {
	names := []string{"Apricot Atoll", "Windglass Isles", "Starfall Ridge"}
	themes := []string{"sunrise", "daylight", "twilight"}
	rng := rand.New(rand.NewSource(seed + int64(round)*7829))
	c := hopCourse{Name: names[round-1], Theme: themes[round-1]}
	c.Platforms = append(c.Platforms, hopPlatform{X: 0, Y: 390, Width: 290, Kind: "start"})
	x, y := 290, 390
	order := rng.Perm(len(hopPatterns))
	if round == 1 {
		// First leg always opens with a generous meadow before remixing.
		for i, v := range order {
			if v == 0 {
				order[0], order[i] = order[i], order[0]
				break
			}
		}
	}
	type upperTrail struct{ p hopPlatform }
	upper := []upperTrail{}
	for chunk := 0; chunk < 3; chunk++ {
		pattern := hopPatterns[order[chunk]]
		c.Routes = append(c.Routes, pattern.name)
		for j := 0; j < 4; j++ {
			x += pattern.gaps[j] + rng.Intn(11) - 5 + (round-1)*3
			y = hopClamp(y+pattern.lifts[j]+rng.Intn(13)-6, 294, 414)
			w := pattern.widths[j] + rng.Intn(21) - 10
			kind := "island"
			if j == pattern.spring {
				kind = "spring"
			}
			if j == pattern.wind {
				kind = "wind"
			}
			gate := 0
			if j == 3 {
				kind = "checkpoint"
				y = 365
				w = 240
				gate = chunk + 1
			}
			p := hopPlatform{X: x, Y: y, Width: w, Kind: kind, Checkpoint: gate > 0, Gate: gate}
			c.Platforms = append(c.Platforms, p)
			// Ground trails are high-contrast, generous rewards with a short
			// rhythm; occasional air coins reward a clean jump over the gap.
			c.Stars = append(c.Stars, hopStar{X: x + w/3, Y: y - 32, Value: 5, Kind: "coin"})
			if j == 1 && chunk > 0 {
				c.Stars = append(c.Stars, hopStar{X: x - 32, Y: y - 59, Value: 5, Kind: "coin"})
			} else {
				c.Stars = append(c.Stars, hopStar{X: x + w*2/3, Y: y - 32, Value: 5, Kind: "coin"})
			}
			// One optional reward shelf per chunk. It overlaps a wide primary
			// island, so missing it always returns to a safe lane. Higher rounds
			// mix stationary and moving shelves for a distinct optional challenge.
			if j == 1 {
				shelf := hopPlatform{X: x + w/2 - 40, Y: y - 117, Width: 100, Kind: "bonus"}
				if round > 1 && (chunk+round+order[chunk])%2 == 0 {
					shelf.Kind = "ferry"
					shelf.Drift = 20
					shelf.Period = 120 + rng.Intn(20)*2
					shelf.Offset = rng.Intn(shelf.Period)
				}
				upper = append(upper, upperTrail{p: shelf})
			}
			x += w
		}
	}
	// Keep the finish platform last. Bonus shelf indices are distinct from
	// checkpoint gates, so landing on a shortcut cannot fabricate progress.
	for _, u := range upper {
		c.Platforms = append(c.Platforms, u.p)
		anchor := len(c.Platforms)
		c.Stars = append(c.Stars, hopStar{X: u.p.X + u.p.Width/2, Y: u.p.Y - 35, Value: 18, Kind: "gem", Anchor: anchor})
	}
	x += 65 + rng.Intn(16)
	finish := hopPlatform{X: x, Y: 380, Width: 310, Kind: "finish"}
	c.Platforms = append(c.Platforms, finish)
	c.Stars = append(c.Stars, hopStar{X: x + 72, Y: finish.Y - 32, Value: 5, Kind: "coin"})
	c.Length = x + finish.Width
	c.FinishX = x + 190
	return c
}
func hopPlatformX(p hopPlatform, tick int) int {
	if p.Drift == 0 || p.Period < 2 {
		return p.X
	}
	half := p.Period / 2
	t := (tick + p.Offset) % p.Period
	if t < half {
		return p.X - p.Drift + 2*p.Drift*t/half
	}
	return p.X + p.Drift - 2*p.Drift*(t-half)/(p.Period-half)
}
func hopStarX(c hopCourse, a hopStar, tick int) int {
	if a.Anchor > 0 && a.Anchor <= len(c.Platforms) {
		p := c.Platforms[a.Anchor-1]
		return a.X + hopPlatformX(p, tick) - p.X
	}
	return a.X
}
func hopStart(c hopCourse) hopRunner {
	return hopRunner{x: 55, y: c.Platforms[0].Y, ground: true, groundIndex: 0, canDash: true, coyote: 12, facing: 1, lastCoinTick: -1000}
}
func hopAbs(a int) int {
	if a < 0 {
		return -a
	}
	return a
}
func hopSign(a int) int {
	if a < 0 {
		return -1
	}
	return 1
}
func hopClamp(a, lo, hi int) int {
	if a < lo {
		return lo
	}
	if a > hi {
		return hi
	}
	return a
}
func hopStep(c hopCourse, s *hopRunner, mask int) {
	if s.finish || s.tick >= hopMaxTicks {
		return
	}
	s.tick++
	jumpEdge := mask&hopJump != 0 && s.prev&hopJump == 0
	dashEdge := mask&hopDash != 0 && s.prev&hopDash == 0
	s.prev = mask
	dir := 0
	if mask&hopLeft != 0 {
		dir--
	}
	if mask&hopRight != 0 {
		dir++
	}
	if dir != 0 {
		s.facing = dir
	}
	if jumpEdge {
		s.buffer = 12
	} else if s.buffer > 0 {
		s.buffer--
	}
	wasGround := s.ground
	if wasGround {
		s.coyote = 12
		s.canDash = true
		if s.groundIndex >= 0 {
			p := c.Platforms[s.groundIndex]
			s.x += hopPlatformX(p, s.tick) - hopPlatformX(p, s.tick-1)
		}
	} else if s.coyote > 0 {
		s.coyote--
	}
	if s.buffer > 0 && s.coyote > 0 {
		s.vy = -18
		if s.groundIndex >= 0 && c.Platforms[s.groundIndex].Kind == "spring" && wasGround {
			s.vy = -21
		}
		s.ground = false
		s.coyote = 0
		s.buffer = 0
		s.jumpAge = 0
	}
	if !s.ground {
		s.jumpAge++
	}
	// Holding jump gives a higher/more forgiving arc. A short tap still
	// clears the whole main lane; releasing near the start trims the arc
	// softly instead of slicing momentum.
	if !s.ground && mask&hopJump == 0 && s.jumpAge >= 5 && s.vy < -12 {
		s.vy = -12
	}
	if dashEdge && !s.ground && s.canDash {
		s.dash = 9
		s.canDash = false
		s.dashDirection = s.facing
		s.vx = s.dashDirection * 12
	}
	if s.dash > 0 {
		s.dash--
		s.vx = s.dashDirection * 12
		// Keep upward momentum, soften a descent. This avoids the previous
		// abrupt vertical clamp and makes the dash feel like forward flight.
		if s.vy > 3 {
			s.vy = 3
		} else if s.vy < 0 {
			s.vy++
		}
	} else {
		target := dir * 6
		if s.vx < target {
			s.vx += 3
			if s.vx > target {
				s.vx = target
			}
		}
		if s.vx > target {
			s.vx -= 3
			if s.vx < target {
				s.vx = target
			}
		}
		// Gentle hang time at the held-jump apex only, integer and replay-safe.
		if !(mask&hopJump != 0 && !s.ground && s.vy >= -3 && s.vy <= 3 && s.tick%2 == 0) {
			s.vy = hopClamp(s.vy+1, -24, 18)
		}
	}
	gust := 0
	if !s.ground && dir != 0 {
		for _, p := range c.Platforms {
			if p.Kind == "wind" && s.x >= p.X-100 && s.x < p.X+p.Width && s.y > p.Y-160 {
				gust = 1
				break
			}
		}
	}
	oldY := s.y
	s.x = hopClamp(s.x+s.vx+gust, 14, c.Length-14)
	s.y += s.vy
	s.ground = false
	s.groundIndex = -1
	if s.vy >= 0 {
		// Select the first (highest) surface crossed, regardless of which lane
		// was appended first. Horizontal edge forgiveness matches visuals.
		landing := -1
		for i, p := range c.Platforms {
			px := hopPlatformX(p, s.tick)
			if s.x+12 > px && s.x-12 < px+p.Width && oldY <= p.Y && s.y >= p.Y && (landing < 0 || p.Y < c.Platforms[landing].Y) {
				landing = i
			}
		}
		if landing >= 0 {
			p := c.Platforms[landing]
			s.y = p.Y
			s.vy = 0
			s.ground = true
			s.groundIndex = landing
			s.canDash = true
			s.dash = 0
			s.jumpAge = 0
			if p.Checkpoint && p.Gate > s.checkpointCount {
				s.cp = landing
				s.checkpointCount = p.Gate
			}
		}
	}
	if s.tick-s.lastCoinTick > 95 {
		s.combo = 0
	}
	for i, a := range c.Stars {
		ax := hopStarX(c, a, s.tick)
		if s.stars&(1<<i) == 0 && hopAbs(s.x-ax) <= 32 && hopAbs(s.y-27-a.Y) <= 34 {
			s.stars |= 1 << i
			s.combo++
			if s.combo > s.bestCombo {
				s.bestCombo = s.combo
			}
			s.lastCoinTick = s.tick
			points := a.Value
			if points <= 0 {
				points = 5
			}
			if a.Kind == "gem" {
				s.gems++
			}
			if s.combo >= 3 {
				points += 2
			} // chain reward, resets on fall or a long break
			s.rewardPoints += points
		}
	}
	if s.y > 620 {
		s.deaths++
		p := c.Platforms[s.cp]
		s.x, s.y = p.X+45, p.Y
		s.vx, s.vy, s.dash, s.buffer, s.jumpAge = 0, 0, 0, 0, 0
		s.ground, s.canDash, s.coyote, s.groundIndex = true, true, 12, s.cp
		s.combo = 0
		s.lastCoinTick = -1000
	}
	if s.x >= c.FinishX && s.ground && s.groundIndex == len(c.Platforms)-1 && s.checkpointCount == 3 {
		s.finish = true
	}
}

func hopStarCount(bits uint32) int {
	n := 0
	for bits != 0 {
		n += int(bits & 1)
		bits >>= 1
	}
	return n
}
func hopScore(s hopRunner) int {
	points := s.checkpointCount*25 + s.rewardPoints
	if s.finish {
		points += 85 + (hopMaxTicks-s.tick)/24
	}
	return points
}

// Legacy RLE encodes a control mask and duration (1..64 ticks) in two
// characters. A packed fallback, advertised in the snapshot, stores three
// 4-bit masks in two alphabet characters. Even a different mask every tick
// occupies at most 1203 characters, safely below the socket's 1920 limit.
// Both encodings use the same duration, membership and physics validation.
type hopInputRun struct{ mask, frames int }

func hopParseReplay(segments []string) ([]hopInputRun, int, error) {
	if len(segments) == 0 || len(segments) > 12 {
		return nil, 0, errors.New("A run needs a valid input replay")
	}
	// All segments are individually bounded before the version check. A
	// packed header cannot smuggle a larger payload through a tiny prefix.
	for _, seg := range segments {
		if len(seg) == 0 || len(seg) > 160 {
			return nil, 0, errors.New("Invalid replay segment")
		}
	}
	if strings.HasPrefix(segments[0], "~") {
		return hopParsePackedReplay(strings.Join(segments, ""))
	}
	// Parse and bound the whole log before doing any simulation under the
	// room mutex. In particular, malicious future-dated logs are cheap to
	// reject without walking all 1800 physics steps.
	runs := make([]hopInputRun, 0, 48)
	ticks := 0
	for _, seg := range segments {
		if len(seg) == 0 || len(seg) > 160 || len(seg)%2 != 0 {
			return nil, 0, errors.New("Invalid replay segment")
		}
		for k := 0; k < len(seg); k += 2 {
			mask := strings.IndexByte(hopAlphabet, seg[k])
			count := strings.IndexByte(hopAlphabet, seg[k+1]) + 1
			if mask < 0 || mask > 15 || count < 1 || ticks+count > hopMaxTicks {
				return nil, 0, errors.New("Invalid or oversized replay")
			}
			ticks += count
			runs = append(runs, hopInputRun{mask: mask, frames: count})
		}
	}
	if ticks == 0 {
		return nil, 0, errors.New("Run is empty")
	}
	return runs, ticks, nil
}

// Packed header: '~' followed by two alphabet digits for the exact frame
// count, then two alphabet digits for each 12-bit block (three masks).
// The final partial block is zero padded; reject noncanonical padding.
func hopParsePackedReplay(encoded string) ([]hopInputRun, int, error) {
	if len(encoded) < 5 || encoded[0] != '~' {
		return nil, 0, errors.New("Invalid packed replay")
	}
	a := strings.IndexByte(hopAlphabet, encoded[1])
	b := strings.IndexByte(hopAlphabet, encoded[2])
	ticks := a*64 + b
	if a < 0 || b < 0 || ticks < 1 || ticks > hopMaxTicks || len(encoded) != 3+2*((ticks+2)/3) {
		return nil, 0, errors.New("Invalid packed replay length")
	}
	// Packed is the worst-case fallback; exact bounded capacity avoids
	// geometric allocation churn when every frame changes control mask.
	runs := make([]hopInputRun, 0, ticks)
	seen := 0
	for i := 3; i < len(encoded); i += 2 {
		hi := strings.IndexByte(hopAlphabet, encoded[i])
		lo := strings.IndexByte(hopAlphabet, encoded[i+1])
		if hi < 0 || lo < 0 {
			return nil, 0, errors.New("Invalid packed replay alphabet")
		}
		block := hi*64 + lo
		for _, shift := range []uint{8, 4, 0} {
			mask := (block >> shift) & 15
			if seen >= ticks {
				if mask != 0 {
					return nil, 0, errors.New("Invalid packed replay padding")
				}
				continue
			}
			seen++
			if n := len(runs); n > 0 && runs[n-1].mask == mask {
				runs[n-1].frames++
			} else {
				runs = append(runs, hopInputRun{mask: mask, frames: 1})
			}
		}
	}
	return runs, ticks, nil
}
func hopSimReplay(c hopCourse, runs []hopInputRun) (hopRunner, error) {
	s := hopStart(c)
	for _, run := range runs {
		for j := 0; j < run.frames; j++ {
			if s.finish {
				return s, errors.New("Replay continues past the finish")
			}
			hopStep(c, &s, run.mask)
		}
	}
	return s, nil
}
func hopReplay(c hopCourse, segments []string) (hopRunner, error) {
	runs, _, err := hopParseReplay(segments)
	if err != nil {
		return hopStart(c), err
	}
	return hopSimReplay(c, runs)
}

type cloudhopCrew struct {
	players  []string
	resumeID string
	members  map[string]bool
	courses  []hopCourse
	scores   map[string]int
	runs     map[string]hopResult
	results  []hopResult
	round    int
	phase    string
	started  time.Time
}

func NewCloudhopCrew(players []string, seed int64) (Engine, error) {
	if len(players) < 1 || len(players) > 8 {
		return nil, errors.New("Cloudhop Crew supports 1–8 players")
	}
	// Opaque, versioned room identity: a resumed tab may restore only this
	// exact course/round. Do not expose the raw seed for future legs.
	resumeID := sha256.Sum256([]byte(fmt.Sprintf("cloudhop-resume-v1:%d", seed)))
	e := &cloudhopCrew{
		resumeID: fmt.Sprintf("%x", resumeID[:12]),
		players:  append([]string(nil), players...),
		members:  map[string]bool{}, scores: map[string]int{}, runs: map[string]hopResult{},
		round: 1, phase: "playing", started: time.Now(),
	}
	for _, p := range players {
		if strings.TrimSpace(p) == "" || e.members[p] {
			return nil, errors.New("Invalid or duplicate player")
		}
		e.members[p] = true
		e.scores[p] = 0
	}
	for r := 1; r <= hopRounds; r++ {
		e.courses = append(e.courses, hopCourseFor(seed, r))
	}
	return e, nil
}
func (e *cloudhopCrew) Duration() time.Duration {
	if e.phase == "playing" {
		return 75 * time.Second
	}
	if e.phase == "reveal" {
		return 10 * time.Second
	}
	return 0
}
func (e *cloudhopCrew) Ready() bool {
	return e.phase == "playing" && len(e.runs) == len(e.players)
}
func (e *cloudhopCrew) Act(player string, action Action) error {
	if !e.members[player] || e.phase != "playing" {
		return errors.New("Run is not open for you")
	}
	if _, locked := e.runs[player]; locked {
		return errors.New("Your run is already locked")
	}
	if action.Kind != "run" || action.Choice != "" || action.Number != 0 || action.Text != "" {
		return errors.New("Submit only a movement replay")
	}
	runs, ticks, err := hopParseReplay(action.Choices)
	if err != nil {
		return err
	}
	// The server phase has an authoritative start. An input log cannot
	// contain more gameplay frames than the round's elapsed real time.
	elapsed := time.Since(e.started) + 500*time.Millisecond
	if time.Duration(ticks)*time.Second/hopHz > elapsed {
		return fmt.Errorf("Run is longer than the current round")
	}
	s, err := hopSimReplay(e.courses[e.round-1], runs)
	if err != nil {
		return err
	}
	e.runs[player] = hopResult{Player: player, Ticks: s.tick, Checkpoints: s.checkpointCount,
		Stars: hopStarCount(s.stars), Gems: s.gems, Combo: s.bestCombo, Rewards: s.rewardPoints, Deaths: s.deaths, Finished: s.finish, Points: hopScore(s)}
	return nil
}
func (e *cloudhopCrew) Advance() {
	switch e.phase {
	case "playing":
		e.results = make([]hopResult, 0, len(e.players))
		for _, p := range e.players {
			r, ok := e.runs[p]
			if !ok {
				r = hopResult{Player: p, Abstained: true}
			}
			e.scores[p] += r.Points
			e.results = append(e.results, r)
		}
		e.phase = "reveal"
	case "reveal":
		if e.round == hopRounds {
			e.phase = "done"
			return
		}
		e.round++
		e.phase = "playing"
		e.runs = make(map[string]hopResult)
		e.results = nil
		e.started = time.Now()
	}
}
func (e *cloudhopCrew) Snapshot(viewer string) Snapshot {
	c := e.courses[e.round-1]
	// Copy public geometry; clients may inspect the whole course, but cannot
	// alter the scene or submit position/score information.
	c.Platforms = append([]hopPlatform(nil), c.Platforms...)
	c.Stars = append([]hopStar(nil), c.Stars...)
	c.Routes = append([]string(nil), c.Routes...)
	data := map[string]any{"course": c, "maxTicks": hopMaxTicks, "replayPacking": 1, "resumeKey": fmt.Sprintf("%s:%d", e.resumeID, e.round), "canPlay": e.members[viewer]}
	if r, ok := e.runs[viewer]; ok {
		data["myRun"] = r
	}
	if e.phase != "playing" {
		data["results"] = append([]hopResult(nil), e.results...)
	}
	scores := map[string]int{}
	locked := []string{}
	for _, p := range e.players {
		scores[p] = e.scores[p]
		if _, ok := e.runs[p]; ok {
			locked = append(locked, p)
		}
	}
	return Snapshot{Round: e.round, Total: hopRounds, Phase: e.phase, Title: "Cloudhop Crew",
		Instruction: "Run, jump and dash across floating islands. Recover at flags, collect coins and optional sky gems, and reach the summit. Race your friends on the same course; every submitted run is replayed by the server.",
		Scores:      scores, Locked: locked, Data: data}
}
