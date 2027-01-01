package party

import (
	"reflect"
	"strconv"
	"testing"
)

func TestAllPartyEnginesTimeoutAndTerminalLifecycle(t *testing.T) {
	constructors := map[string]struct {
		new     func([]string, int64) (Engine, error)
		players []string
	}{
		"dispatch": {NewAtlasDispatch, []string{"A", "B"}},
		"casebook": {NewCasebook, []string{"A", "B"}},
		"daily":    {NewDailyCircuit, []string{"A"}},
		"market":   {NewPassportMarket, []string{"A", "B"}},
		"garden":   {NewSignalGarden, []string{"A", "B"}},
		"split":    {NewSplitDecision, []string{"A", "B"}},
	}
	for name, spec := range constructors {
		t.Run(name, func(t *testing.T) {
			e, err := spec.new(spec.players, 42)
			if err != nil {
				t.Fatal(err)
			}
			total := e.Snapshot("A").Total
			for round := 1; round <= total; round++ {
				s := e.Snapshot("A")
				if s.Phase != "playing" || s.Round != round || len(s.Locked) != 0 || e.Ready() || e.Duration() <= 0 {
					t.Fatalf("unexpected initial round %d: %+v", round, s)
				}
				if err := e.Act("Spectator", Action{Kind: "answer", Choice: "A"}); err == nil {
					t.Fatal("spectator action accepted")
				}
				e.Advance() // no one answered: a timeout must not create another round or extra points.
				s = e.Snapshot("A")
				if s.Phase != "reveal" || s.Round != round || e.Ready() || e.Duration() <= 0 {
					t.Fatalf("unexpected reveal %d: %+v", round, s)
				}
				for p, points := range s.Scores {
					if points != 0 {
						t.Fatalf("timeout gave %s %d points", p, points)
					}
				}
				if err := e.Act("A", Action{Kind: "answer", Choice: "A"}); err == nil {
					t.Fatal("reveal accepts action")
				}
				e.Advance()
			}
			final := e.Snapshot("A")
			if final.Phase != "done" || final.Round != total || e.Duration() != 0 || e.Ready() {
				t.Fatalf("unexpected final: %+v", final)
			}
			for i := 0; i < 5; i++ {
				e.Advance()
				if err := e.Act("A", Action{Kind: "answer", Choice: "A"}); err == nil {
					t.Fatal("terminal action accepted")
				}
			}
			if !reflect.DeepEqual(final, e.Snapshot("A")) {
				t.Fatal("terminal snapshot changes")
			}
		})
	}
}

func TestPartyRejectsUnexpectedFieldsWithoutMutation(t *testing.T) {
	cases := []struct {
		name   string
		new    func([]string, int64) (Engine, error)
		action Action
	}{
		{"dispatch", NewAtlasDispatch, Action{Kind: "share", Choice: "A"}},
		{"casebook", NewCasebook, Action{Kind: "inspect", Choice: "0", Choices: []string{"extra"}}},
		{"market", NewPassportMarket, Action{Kind: "pass", Text: "extra"}},
		{"garden", NewSignalGarden, Action{Kind: "claim", Choice: "0", Number: 1}},
		{"split", NewSplitDecision, Action{Kind: "vote", Choice: "A", Text: "extra"}},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			e, err := c.new([]string{"A", "B"}, 7)
			if err != nil {
				t.Fatal(err)
			}
			before := e.Snapshot("A")
			if err = e.Act("A", c.action); err == nil {
				t.Fatal("invalid payload accepted")
			}
			if !reflect.DeepEqual(before, e.Snapshot("A")) {
				t.Fatal("invalid payload changed state")
			}
		})
	}
}

// Drive complete matches through both phase transitions, not merely a single
// round. Score is an accumulation of resolved rounds, and a retry against
// the same locked round cannot change it.
func TestPartyCompleteMatchesAccumulateScoresExactlyOnce(t *testing.T) {
	t.Run("casebook", func(t *testing.T) {
		engine, err := NewCasebook([]string{"A", "B"}, 91)
		if err != nil {
			t.Fatal(err)
		}
		c := engine.(*casebook)
		for round := 1; round <= caseRounds; round++ {
			d := c.solution()
			a := Action{Kind: "deduce", Choices: []string{d.Suspect, d.Place}}
			for _, p := range []string{"A", "B"} {
				if err := c.Act(p, a); err != nil {
					t.Fatal(err)
				}
				if c.Act(p, a) == nil {
					t.Fatal("duplicate deduction accepted")
				}
				if c.Snapshot(p).Scores[p] != (round-1)*130 {
					t.Fatal("earned score before reveal")
				}
			}
			if !c.Ready() {
				t.Fatal("all locked but not ready")
			}
			c.Advance()
			s := c.Snapshot("A")
			for _, points := range s.Scores {
				if points != round*130 {
					t.Fatalf("unexpected cumulative score %d at round %d", points, round)
				}
			}
			c.Advance()
		}
		if c.Snapshot("A").Phase != "done" || c.Snapshot("A").Scores["A"] != caseRounds*130 {
			t.Fatal("wrong final casebook score")
		}
	})
	t.Run("garden", func(t *testing.T) {
		engine, err := NewSignalGarden([]string{"A", "B"}, 91)
		if err != nil {
			t.Fatal(err)
		}
		g := engine.(*signalGarden)
		expected := 0
		for round := 1; round <= gardenRounds; round++ {
			idx := -1
			for i := range g.board {
				if len(g.cluster(i)) >= 2 {
					idx = i
					break
				}
			}
			if idx < 0 {
				t.Fatal("no eligible clusters")
			}
			expected += len(g.cluster(idx)) * 10 / 2
			a := Action{Kind: "claim", Choice: strconv.Itoa(idx)}
			for _, p := range []string{"A", "B"} {
				if err := g.Act(p, a); err != nil {
					t.Fatal(err)
				}
				if g.Act(p, a) == nil {
					t.Fatal("duplicate claim accepted")
				}
			}
			if !g.Ready() {
				t.Fatal("all locked but not ready")
			}
			g.Advance()
			for _, points := range g.Snapshot("A").Scores {
				if points != expected {
					t.Fatalf("wrong total %d, want %d", points, expected)
				}
			}
			g.Advance()
		}
		s := g.Snapshot("A")
		if s.Phase != "done" || s.Scores["A"] != expected || s.Scores["B"] != expected {
			t.Fatal("wrong final garden score")
		}
	})
}
