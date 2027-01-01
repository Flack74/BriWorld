package party

import (
	"reflect"
	"testing"
)

func TestSplitDecisionRejectsInvalidPlayers(t *testing.T) {
	for _, players := range [][]string{{}, {"a"}, {"a", "a"}, {"a", ""}, {"a", "b", "c", "d", "e", "f", "g"}} {
		if _, err := NewSplitDecision(players, 1); err == nil {
			t.Fatalf("accepted invalid players: %v", players)
		}
	}
}

func TestSplitDecisionSecrecyAndScoring(t *testing.T) {
	e, err := NewSplitDecision([]string{"Asha", "Jo", "Lee"}, 17)
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		player string
		action Action
	}{
		{"stranger", Action{Kind: "vote", Choice: "A", Number: 0}},
		{"Asha", Action{Kind: "vote", Choice: "C", Number: 0}},
		{"Asha", Action{Kind: "vote", Choice: "B", Number: 3}},
		{"Asha", Action{Kind: "vote", Choice: "B", Number: -1}},
		{"Asha", Action{Kind: "peek", Choice: "A", Number: 1}},
	} {
		if err := e.Act(tc.player, tc.action); err == nil {
			t.Fatalf("accepted invalid action %+v", tc)
		}
	}
	if err := e.Act("Asha", Action{Kind: "vote", Choice: "A", Number: 1}); err != nil {
		t.Fatal(err)
	}
	if err := e.Act("Asha", Action{Kind: "vote", Choice: "B", Number: 0}); err == nil {
		t.Fatal("accepted duplicate vote")
	}
	if e.Ready() {
		t.Fatal("early ready")
	}
	other := e.Snapshot("Jo")
	for _, key := range []string{"my_choice", "my_prediction", "count_a", "count_b", "results"} {
		if _, ok := other.Data[key]; ok {
			t.Fatalf("private vote leaked: %s", key)
		}
	}
	if !reflect.DeepEqual(other.Locked, []string{"Asha"}) {
		t.Fatalf("unexpected locks: %v", other.Locked)
	}
	own := e.Snapshot("Asha")
	if own.Data["my_choice"] != "A" || own.Data["my_prediction"] != 1 {
		t.Fatalf("own vote lost: %+v", own.Data)
	}
	if err := e.Act("Jo", Action{Kind: "vote", Choice: "A", Number: 0}); err != nil {
		t.Fatal(err)
	}
	if err := e.Act("Lee", Action{Kind: "vote", Choice: "B", Number: 0}); err != nil {
		t.Fatal(err)
	}
	if !e.Ready() {
		t.Fatal("all players locked but not ready")
	}
	e.Advance()
	s := e.Snapshot("Lee")
	if s.Phase != "reveal" || s.Data["count_a"] != 2 || s.Data["count_b"] != 1 {
		t.Fatalf("bad reveal %+v", s)
	}
	if !reflect.DeepEqual(s.Scores, map[string]int{"Asha": 100, "Jo": 30, "Lee": 0}) {
		t.Fatalf("bad scores: %v", s.Scores)
	}
	if err := e.Act("Jo", Action{Kind: "vote", Choice: "B", Number: 0}); err == nil {
		t.Fatal("accepted post-reveal vote")
	}
	e.Advance()
	next := e.Snapshot("Asha")
	if next.Round != 2 || next.Phase != "playing" || len(next.Locked) != 0 {
		t.Fatalf("bad next round %+v", next)
	}
	if _, ok := next.Data["results"]; ok {
		t.Fatal("old result leaked")
	}
	s.Scores["Jo"] = 900
	if e.Snapshot("Jo").Scores["Jo"] != 30 {
		t.Fatal("snapshot mutated authoritative score")
	}
}

func TestSplitDecisionTimeoutAndTwoPlayer(t *testing.T) {
	e, _ := NewSplitDecision([]string{"a", "b"}, 21)
	if err := e.Act("a", Action{Kind: "vote", Choice: "B", Number: 0}); err != nil {
		t.Fatal(err)
	}
	e.Advance()
	s := e.Snapshot("a")
	if s.Scores["a"] != 100 || s.Scores["b"] != 0 || s.Data["abstained"] != 1 || s.Data["count_b"] != 1 {
		t.Fatalf("bad timeout %+v", s)
	}
	e.Advance()
	// A two-player room awards no partial points for an incorrect prediction.
	_ = e.Act("a", Action{Kind: "vote", Choice: "A", Number: 1})
	_ = e.Act("b", Action{Kind: "vote", Choice: "B", Number: 1})
	e.Advance()
	s = e.Snapshot("a")
	if s.Scores["a"] != 100 || s.Scores["b"] != 100 {
		t.Fatalf("unexpected two-player score %v", s.Scores)
	}
}

func TestSplitDecisionDeterministicComplete(t *testing.T) {
	e1, _ := NewSplitDecision([]string{"a", "b"}, 789)
	e2, _ := NewSplitDecision([]string{"a", "b"}, 789)
	seen := map[string]bool{}
	for i := 1; i <= splitRounds; i++ {
		s1, s2 := e1.Snapshot("a"), e2.Snapshot("a")
		if !reflect.DeepEqual(s1, s2) || s1.Round != i {
			t.Fatalf("seed mismatch round %d", i)
		}
		prompt := s1.Data["prompt"].(string)
		if seen[prompt] {
			t.Fatal("duplicate prompt")
		}
		seen[prompt] = true
		e1.Advance()
		e2.Advance()
		e1.Advance()
		e2.Advance()
	}
	if s := e1.Snapshot("a"); s.Phase != "done" || e1.Duration() != 0 || e1.Ready() {
		t.Fatalf("not complete: %+v", s)
	}
}
