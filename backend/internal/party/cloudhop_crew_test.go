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
