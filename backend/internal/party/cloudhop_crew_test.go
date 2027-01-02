package party

import (
	"reflect"
	"strings"
	"testing"
	"time"
)

func hopEncodeForTest(masks []int) []string {
	var pairs []byte
	for i := 0; i < len(masks); {
		n := 1
		for i+n < len(masks) && n < 64 && masks[i+n] == masks[i] {
			n++
		}
		pairs = append(pairs, hopAlphabet[masks[i]], hopAlphabet[n-1])
		i += n
	}
	var parts []string
	for len(pairs) > 0 {
		n := 160
		if len(pairs) < n {
			n = len(pairs)
		}
		parts = append(parts, string(pairs[:n]))
		pairs = pairs[n:]
	}
	return parts
}

func hopAutoCourse(c hopCourse) (hopRunner, []string) {
	s := hopStart(c)
	var masks []int
	for !s.finish && s.tick < hopMaxTicks {
		mask := hopRight
		if s.ground && s.groundIndex >= 0 {
			p := c.Platforms[s.groundIndex]
			if s.groundIndex != len(c.Platforms)-1 && s.x >= p.X+p.Width-24 {
				mask |= hopJump
			}
		}
		hopStep(c, &s, mask)
		masks = append(masks, mask)
	}
	return s, hopEncodeForTest(masks)
}

func TestCloudhopSeededCoursesPlayable(t *testing.T) {
	for seed := int64(0); seed < 100; seed++ {
		for round := 1; round <= hopRounds; round++ {
			c := hopCourseFor(seed, round)
			got, log := hopAutoCourse(c)
			if !got.finish {
				t.Fatalf("seed %d round %d stalled at (%d,%d), checkpoint %d, falls %d", seed, round, got.x, got.y, got.cp, got.deaths)
			}
			if len(log) > 12 {
				t.Fatalf("run too big %d", len(log))
			}
			replayed, err := hopReplay(c, log)
			if err != nil || !reflect.DeepEqual(got, replayed) {
				t.Fatalf("replay mismatch %v", err)
			}
		}
	}
}
func TestCloudhopServerAuthoritative(t *testing.T) {
	raw, err := NewCloudhopCrew([]string{"a", "b"}, 99)
	if err != nil {
		t.Fatal(err)
	}
	e := raw.(*cloudhopCrew)
	e.started = time.Now().Add(-time.Minute)
	c := e.courses[0]
	r, log := hopAutoCourse(c)
	if !r.finish {
		t.Fatal("fixture didn't finish")
	}
	if e.Act("outside", Action{Kind: "run", Choices: log}) == nil {
		t.Fatal("stranger allowed")
	}
	if e.Act("a", Action{Kind: "run", Number: 99999, Choices: log}) == nil {
		t.Fatal("score injection accepted")
	}
	if e.Act("a", Action{Kind: "run", Choices: []string{"zA"}}) == nil {
		t.Fatal("invalid mask accepted")
	}
	if e.Act("a", Action{Kind: "run", Choices: []string{"AA", "??"}}) == nil {
		t.Fatal("invalid alphabet accepted")
	}
	if e.Act("a", Action{Kind: "run", Choices: []string{"A"}}) == nil {
		t.Fatal("odd replay length accepted")
	}
	if e.Act("a", Action{Kind: "run", Choices: log}) != nil {
		t.Fatal("valid replay rejected")
	}
	if e.Act("a", Action{Kind: "run", Choices: log}) == nil {
		t.Fatal("duplicate accepted")
	}
	if _, ok := e.Snapshot("b").Data["myRun"]; ok {
		t.Fatal("private run leaked")
	}
	if e.Snapshot("").Data["canPlay"] != false {
		t.Fatal("spectator allowed")
	}
	if e.Ready() {
		t.Fatal("premature ready")
	}
	e.Advance()
	if e.scores["a"] != hopScore(r) || e.scores["b"] != 0 {
		t.Fatal("bad scoring")
	}
	if e.Snapshot("").Data["results"] == nil {
		t.Fatal("reveal missing")
	}
	e.Advance()
	if e.round != 2 || e.phase != "playing" || e.Ready() {
		t.Fatal("reset failed")
	}
}
func TestCloudhopEarlyTimeAndExtraReplay(t *testing.T) {
	raw, _ := NewCloudhopCrew([]string{"a"}, 99)
	e := raw.(*cloudhopCrew)
	r, log := hopAutoCourse(e.courses[0])
	if !r.finish {
		t.Fatal("fixture")
	}
	if e.Act("a", Action{Kind: "run", Choices: log}) == nil {
		t.Fatal("future simulation accepted")
	}
	log = append(log, "AA")
	// The hypothetical replay would fail after completion. Verify its future
	// duration is rejected *before* doing simulation at room start.
	if err := e.Act("a", Action{Kind: "run", Choices: log}); err == nil || !strings.Contains(err.Error(), "longer") {
		t.Fatalf("future-dated replay was simulated before timing validation: %v", err)
	}
	if _, err := hopReplay(e.courses[0], log); err == nil {
		t.Fatal("extra finish frames accepted")
	}
}

func TestCloudhopTimeoutAndCapacity(t *testing.T) {
	players := []string{"a", "b", "c", "d", "e", "f", "g", "h"}
	if _, err := NewCloudhopCrew(players, 7); err != nil {
		t.Fatal(err)
	}
	if _, err := NewCloudhopCrew(append(players, "i"), 7); err == nil {
		t.Fatal("nine-player room allowed")
	}
	if _, err := NewCloudhopCrew([]string{"a", "a"}, 7); err == nil {
		t.Fatal("duplicate player allowed")
	}
	raw, err := NewCloudhopCrew([]string{"solo"}, 7)
	if err != nil {
		t.Fatal(err)
	}
	e := raw.(*cloudhopCrew)
	for round := 1; round <= hopRounds; round++ {
		if e.Ready() || e.Duration() != 75*time.Second {
			t.Fatal("new round must wait for run or timeout")
		}
		e.Advance()
		if e.Duration() != 10*time.Second || e.Snapshot("solo").Data["results"].([]hopResult)[0].Abstained != true || e.scores["solo"] != 0 {
			t.Fatal("timeout must reveal an abstention")
		}
		e.Advance()
	}
	if e.phase != "done" || e.Duration() != 0 || e.Ready() {
		t.Fatal("game did not finish")
	}
}

func BenchmarkCloudhopReplay(b *testing.B) {
	c := hopCourseFor(99, 3)
	_, log := hopAutoCourse(c)
	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if _, err := hopReplay(c, log); err != nil {
			b.Fatal(err)
		}
	}
}
func BenchmarkCloudhopMaxDurationReplay(b *testing.B) {
	c := hopCourseFor(99, 3)
	log := hopEncodeForTest(make([]int, hopMaxTicks))
	b.ReportAllocs()
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if _, err := hopReplay(c, log); err != nil {
			b.Fatal(err)
		}
	}
}

func TestCloudhopOptionalGemsAndFerries(t *testing.T) {
	for seed := int64(0); seed < 30; seed++ {
		for round := 1; round <= 3; round++ {
			c := hopCourseFor(seed, round)
			if len(c.Stars) != 28 || len(c.Routes) != 3 {
				t.Fatalf("seed %d invalid reward or route count", seed)
			}
			for _, gem := range c.Stars {
				if gem.Kind != "gem" {
					continue
				}
				shelf := c.Platforms[gem.Anchor-1]
				found := -1
				for i, p := range c.Platforms {
					if p.Y == shelf.Y+117 && shelf.X >= p.X && shelf.X+shelf.Width <= p.X+p.Width {
						found = i
						break
					}
				}
				if found < 0 {
					t.Fatalf("unreachable gem seed %d, round %d", seed, round)
				}
				s := hopStart(c)
				s.x = gem.X
				s.y = c.Platforms[found].Y
				s.groundIndex = found
				for i := 0; i < 42; i++ {
					hopStep(c, &s, hopJump)
				}
				if s.gems != 1 || s.rewardPoints < 18 {
					t.Fatalf("held jump failed shelf seed %d round %d: %#v", seed, round, s)
				}
				if shelf.Drift > 0 {
					s = hopStart(c)
					s.groundIndex = gem.Anchor - 1
					s.x = hopPlatformX(shelf, 0) + shelf.Width/2
					s.y = shelf.Y
					start := s.x - hopPlatformX(shelf, 0)
					for i := 0; i < 20; i++ {
						hopStep(c, &s, 0)
					}
					if !s.ground || s.x-hopPlatformX(shelf, s.tick) != start {
						t.Fatal("moving shelf failed to carry stationary player")
					}
				}
			}
		}
	}
}
func TestCloudhopRewardsAndVariation(t *testing.T) {
	seen := map[string]bool{}
	for seed := int64(0); seed < 100; seed++ {
		c := hopCourseFor(seed, 1)
		seen[strings.Join(c.Routes, ",")] = true
		s := hopStart(c)
		for !s.finish && s.tick < hopMaxTicks {
			mask := hopRight
			if s.ground && s.groundIndex >= 0 && s.groundIndex != len(c.Platforms)-1 {
				p := c.Platforms[s.groundIndex]
				if s.x >= hopPlatformX(p, s.tick)+p.Width-46 {
					mask |= hopJump
				}
			}
			hopStep(c, &s, mask)
		}
		if !s.finish || s.rewardPoints == 0 || s.bestCombo < 3 {
			t.Fatalf("early-tap route/rewards failed seed %d: %#v", seed, s)
		}
	}
	if len(seen) < 15 {
		t.Fatalf("insufficient route combinations: %d", len(seen))
	}
}

// Ten head-to-head seeded race simulations use distinct strategy inputs. The
// player who pursues gems can score differently from the quick lower-lane
// runner, and a delayed or mistaken jump must remain a recoverable outcome.
func TestCloudhopStrategyRaces(t *testing.T) {
	for seed := int64(101); seed < 111; seed++ {
		c := hopCourseFor(seed, int(seed%3)+1)
		fast, _ := hopAutoCourse(c)
		rich := hopStart(c)
		attempted := map[int]bool{}
		var masks []int
		for !rich.finish && rich.tick < hopMaxTicks {
			mask := hopRight
			if rich.ground && rich.groundIndex >= 0 {
				p := c.Platforms[rich.groundIndex]
				// Pause beneath each shelf, hold jump to collect a gem, then navigate
				// the main route. Use actual physics inputs, not a seeded score.
				for i, a := range c.Stars {
					if a.Kind != "gem" || attempted[i] {
						continue
					}
					shelf := c.Platforms[a.Anchor-1]
					if p.Y == shelf.Y+117 && rich.x >= shelf.X+8 && rich.x < shelf.X+shelf.Width-8 {
						attempted[i] = true
						for j := 0; j < 30; j++ {
							hopStep(c, &rich, hopJump)
							masks = append(masks, hopJump)
						}
						break
					}
				}
				if rich.ground && rich.groundIndex >= 0 && rich.groundIndex != len(c.Platforms)-1 {
					p = c.Platforms[rich.groundIndex]
					if rich.x >= hopPlatformX(p, rich.tick)+p.Width-24 {
						mask |= hopJump
					}
				}
			}
			if rich.tick >= hopMaxTicks || rich.finish {
				break
			}
			hopStep(c, &rich, mask)
			masks = append(masks, mask)
		}
		if !fast.finish || !rich.finish || rich.gems < 1 || rich.tick <= fast.tick {
			t.Fatalf("race strategy failed seed=%d fast=%#v rich=%#v", seed, fast, rich)
		}
		if hopScore(rich) <= hopScore(fast) {
			t.Fatalf("bonus route not rewarded seed=%d fast=%d rich=%d", seed, hopScore(fast), hopScore(rich))
		}
		// A deliberate missed first gap is an honest recovery, not a score
		// fabricated from the checkpoint state. The race still finishes.
		recovering := hopStart(c)
		var mistakes []int
		for recovering.deaths == 0 && recovering.tick < 180 {
			hopStep(c, &recovering, hopRight)
			mistakes = append(mistakes, hopRight)
		}
		if recovering.deaths != 1 {
			t.Fatalf("expected missed gap recovery, %d", seed)
		}
		for !recovering.finish && recovering.tick < hopMaxTicks {
			mask := hopRight
			if recovering.ground && recovering.groundIndex >= 0 && recovering.groundIndex != len(c.Platforms)-1 {
				p := c.Platforms[recovering.groundIndex]
				if recovering.x >= hopPlatformX(p, recovering.tick)+p.Width-24 {
					mask |= hopJump
				}
			}
			hopStep(c, &recovering, mask)
			mistakes = append(mistakes, mask)
		}
		if !recovering.finish || recovering.tick <= fast.tick || recovering.deaths < 1 {
			t.Fatalf("recovery strategy failed seed %d", seed)
		}
		replayed, err := hopReplay(c, hopEncodeForTest(mistakes))
		if err != nil || !reflect.DeepEqual(replayed, recovering) {
			t.Fatalf("recovery replay mismatch: %v", err)
		}

		replay, err := hopReplay(c, hopEncodeForTest(masks))
		if err != nil || !reflect.DeepEqual(replay, rich) {
			t.Fatalf("strategy replay reject seed=%d: %v", seed, err)
		}
	}
}
