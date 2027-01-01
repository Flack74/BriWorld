package party

import (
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

type hopPlatform struct {
	X          int    `json:"x"`
	Y          int    `json:"y"`
	Width      int    `json:"width"`
	Kind       string `json:"kind"`
	Checkpoint bool   `json:"checkpoint"`
}
type hopStar struct {
	X int `json:"x"`
	Y int `json:"y"`
}
type hopCourse struct {
	Name      string        `json:"name"`
	Theme     string        `json:"theme"`
	Platforms []hopPlatform `json:"platforms"`
	Stars     []hopStar     `json:"stars"`
	Length    int           `json:"length"`
	FinishX   int           `json:"finishX"`
}
type hopRunner struct {
	x, y, vx, vy, tick, cp, checkpointCount, coyote, buffer, dash int
	deaths, prev, groundIndex                                     int
	ground, canDash, finish                                       bool
	stars                                                         uint32
}
type hopResult struct {
	Player      string `json:"player"`
	Ticks       int    `json:"ticks"`
	Checkpoints int    `json:"checkpoints"`
	Stars       int    `json:"stars"`
	Deaths      int    `json:"deaths"`
	Finished    bool   `json:"finished"`
	Points      int    `json:"points"`
	Abstained   bool   `json:"abstained"`
}

func hopCourseFor(seed int64, round int) hopCourse {
	names := []string{"Apricot Atoll", "Windglass Isles", "Starfall Ridge"}
	themes := []string{"sunrise", "daylight", "twilight"}
	rng := rand.New(rand.NewSource(seed + int64(round)*7829))
	c := hopCourse{Name: names[round-1], Theme: themes[round-1]}
	c.Platforms = append(c.Platforms, hopPlatform{X: 0, Y: 390, Width: 300, Kind: "start"})
	x, y := 300, 390
	// Reachable under a normal jump. Dash and spring islands provide easier
	// recovery and optional shortcuts, never an obligatory pixel-perfect jump.
	for i := 1; i <= 13; i++ {
		gap := 70 + rng.Intn(28) + (round-1)*8
		if i%3 == 0 {
			gap += 8
		}
		x += gap
		dy := rng.Intn(45) - 22
		y += dy
		if y < 270 {
			y = 270
		}
		if y > 416 {
			y = 416
		}
		width := 178 + rng.Intn(58)
		kind := "island"
		if (i+round)%4 == 0 {
			kind = "spring"
		}
		if (i+round)%5 == 0 {
			kind = "wind"
		}
		checkpoint := i == 4 || i == 8 || i == 12
		if checkpoint {
			kind = "checkpoint"
			y = 365
			width = 240
		}
		if i == 13 {
			kind = "finish"
			width = 320
			y = 380
		}
		c.Platforms = append(c.Platforms, hopPlatform{X: x, Y: y, Width: width, Kind: kind, Checkpoint: checkpoint})
		if i < 13 {
			c.Stars = append(c.Stars, hopStar{X: x + width/2, Y: y - 38})
		}
		x += width
	}
	last := c.Platforms[len(c.Platforms)-1]
	c.Length = x
	c.FinishX = last.X + 190
	return c
}

func hopStart(c hopCourse) hopRunner {
	return hopRunner{x: 55, y: c.Platforms[0].Y, ground: true,
		groundIndex: 0, canDash: true, coyote: 5}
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
	// Edges, not key repeats. Holding jump doesn't make the player auto-hop.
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
	if jumpEdge {
		s.buffer = 7
	} else if s.buffer > 0 {
		s.buffer--
	}
	wasGround := s.ground
	if wasGround {
		s.coyote = 5
		s.canDash = true
	} else if s.coyote > 0 {
		s.coyote--
	}
	if s.buffer > 0 && s.coyote > 0 {
		s.vy = -16
		if s.groundIndex >= 0 && c.Platforms[s.groundIndex].Kind == "spring" && wasGround {
			s.vy = -20
		}
		s.ground = false
		s.coyote = 0
		s.buffer = 0
	}
	if dashEdge && !wasGround && s.canDash && dir != 0 {
		s.dash = 11
		s.canDash = false
		s.vx = dir * 11
	}
	if s.dash > 0 {
		s.dash--
		s.vx = hopSign(s.vx) * 11
		// An air dash briefly slows the fall; it cannot grant infinite flight.
		s.vy = hopClamp(s.vy, -4, 4)
	} else {
		target := dir * 6
		if s.vx < target {
			s.vx += 2
			if s.vx > target {
				s.vx = target
			}
		}
		if s.vx > target {
			s.vx -= 2
			if s.vx < target {
				s.vx = target
			}
		}
		s.vy = hopClamp(s.vy+1, -24, 18)
	}
	// A gentle tailwind near marked islands. The effect is bounded and is
	// visually signalled; it cannot move a stationary or grounded player.
	gust := 0
	if !s.ground && dir != 0 {
		for _, p := range c.Platforms {
			if p.Kind == "wind" && s.x >= p.X-100 && s.x < p.X+p.Width && s.y > p.Y-150 {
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
		for i, p := range c.Platforms {
			if s.x+9 > p.X && s.x-9 < p.X+p.Width && oldY <= p.Y && s.y >= p.Y {
				s.y = p.Y
				s.vy = 0
				s.ground = true
				s.groundIndex = i
				s.canDash = true
				s.dash = 0
				if p.Checkpoint && i > s.cp {
					s.cp = i
					s.checkpointCount = i / 4
				}
				break
			}
		}
	}
	for i, a := range c.Stars {
		if s.stars&(1<<i) == 0 && hopAbs(s.x-a.X) < 25 && hopAbs(s.y-24-a.Y) < 28 {
			s.stars |= 1 << i
		}
	}
	if s.y > 590 {
		s.deaths++
		p := c.Platforms[s.cp]
		s.x, s.y = p.X+45, p.Y
		s.vx, s.vy, s.dash, s.buffer = 0, 0, 0, 0
		s.ground, s.canDash, s.coyote, s.groundIndex = true, true, 5, s.cp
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
	points := s.checkpointCount*20 + hopStarCount(s.stars)*5
	if s.finish {
		points += 70 + (hopMaxTicks-s.tick)/24
	}
	return points
}

// RLE format: character 1 is a 4-bit control mask, character 2 is a
// duration of 1..64 frames. A maximum of 960 pairs, 1800 simulated frames,
// and a tiny fixed scene keep replay CPU and allocation costs bounded.
type hopInputRun struct{ mask, frames int }

func hopParseReplay(segments []string) ([]hopInputRun, int, error) {
	if len(segments) == 0 || len(segments) > 12 {
		return nil, 0, errors.New("A run needs a valid input replay")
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
	players []string
	members map[string]bool
	courses []hopCourse
	scores  map[string]int
	runs    map[string]hopResult
	results []hopResult
	round   int
	phase   string
	started time.Time
}

func NewCloudhopCrew(players []string, seed int64) (Engine, error) {
	if len(players) < 1 || len(players) > 8 {
		return nil, errors.New("Cloudhop Crew supports 1–8 players")
	}
	e := &cloudhopCrew{
		players: append([]string(nil), players...),
		members: map[string]bool{}, scores: map[string]int{}, runs: map[string]hopResult{},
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
		Stars: hopStarCount(s.stars), Deaths: s.deaths, Finished: s.finish, Points: hopScore(s)}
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
	data := map[string]any{"course": c, "maxTicks": hopMaxTicks, "canPlay": e.members[viewer]}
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
		Instruction: "Run, jump and dash across floating islands. Recover at flags, collect stars, and reach the summit. Race your friends on the same course; every submitted run is replayed by the server.",
		Scores:      scores, Locked: locked, Data: data}
}
