package party

import (
	"encoding/json"
	"fmt"
	"reflect"
	"strings"
	"testing"
)

func coutureValid(t *testing.T, g *critterCouture) []string {
	t.Helper()
	// Build a legal full-tag look from the complete catalog, also proving brief solvability.
	for _, base := range []string{"fox"} {
		for _, h := range g.catalog {
			if h.Slot != "hat" {
				continue
			}
			for _, w := range g.catalog {
				if w.Slot != "wear" {
					continue
				}
				for _, p := range g.catalog {
					if p.Slot != "prop" {
						continue
					}
					for _, pose := range g.catalog {
						if pose.Slot != "pose" {
							continue
						}
						c := []string{base, h.ID, w.ID, p.ID, pose.ID}
						l, e := g.verifyLook(c)
						if e == nil && len(l.Tags) == 3 {
							return c
						}
					}
				}
			}
		}
	}
	t.Fatalf("unsolvable brief: %s", g.brief().Title)
	return nil
}
func TestCritterCouturePrivacyScoringAndLifecycle(t *testing.T) {
	e, err := NewCritterCouture([]string{"A", "B", "C"}, 2)
	if err != nil {
		t.Fatal(err)
	}
	g := e.(*critterCouture)
	for round := 1; round <= coutureRounds; round++ {
		valid := coutureValid(t, g)
		for _, p := range g.players {
			if err := g.Act(p, Action{Kind: "wardrobe_lock", Choices: valid}); err != nil {
				t.Fatal(err)
			}
		}
		if !g.Ready() {
			t.Fatal("dress not ready")
		}
		if err := g.Act("A", Action{Kind: "wardrobe_lock", Choices: valid}); err == nil {
			t.Fatal("duplicate look")
		}
		if _, ok := g.Snapshot("").Data["own_look"]; ok {
			t.Fatal("spectator sees look")
		}
		g.Advance()
		if g.stage != "vote" || g.phase != "playing" {
			t.Fatal("vote phase")
		}
		v := g.Snapshot("A")
		own := v.Data["own_id"].(string)
		if err := g.Act("A", Action{Kind: "runway_vote", Choice: own}); err == nil {
			t.Fatal("self vote accepted")
		}
		looks := v.Data["looks"].([]coutureLook)
		for _, l := range looks {
			if l.Author != "" || l.Objective != 0 || l.Votes != 0 || len(l.Tags) > 0 {
				t.Fatal("anonymous vote leaks result")
			}
		}
		for i, p := range g.players {
			other := g.players[(i+1)%3]
			if err := g.Act(p, Action{Kind: "runway_vote", Choice: g.looks[other].ID}); err != nil {
				t.Fatal(err)
			}
		}
		if !g.Ready() {
			t.Fatal("vote not ready")
		}
		g.Advance()
		if g.phase != "reveal" || len(g.results) != 3 {
			t.Fatal("reveal not complete")
		}
		for _, l := range g.results {
			if l.Objective != 60 || l.Votes != 1 || l.Points != 80 {
				t.Fatalf("invalid scoring: %+v", l)
			}
		}
		if g.scores["A"] != 80*round {
			t.Fatal("wrong cumulative score")
		}
		if err := g.Act("A", Action{Kind: "runway_vote", Choice: "look-1"}); err == nil {
			t.Fatal("late vote")
		}
		g.Advance()
	}
	if g.phase != "done" || g.scores["A"] != 240 {
		t.Fatal("incorrect final state")
	}
}
func TestCritterCoutureBudgetAndSolo(t *testing.T) {
	e, _ := NewCritterCouture([]string{"A"}, 0)
	g := e.(*critterCouture)
	for _, c := range [][]string{{"fox", "crown", "cape", "scepter", "twirl"}, {"fox", "fox", "plain", "empty", "wave"}, {"fox", "bogus", "plain", "empty", "wave"}} {
		if err := g.Act("A", Action{Kind: "wardrobe_lock", Choices: c}); err == nil {
			t.Fatalf("accepted %v", c)
		}
	}
	valid := coutureValid(t, g)
	if err := g.Act("spectator", Action{Kind: "wardrobe_lock", Choices: valid}); err == nil {
		t.Fatal("spectator played")
	}
	if err := g.Act("A", Action{Kind: "wardrobe_lock", Choices: valid}); err != nil {
		t.Fatal(err)
	}
	g.Advance()
	if g.stage != "results" || g.results[0].Stars != 3 || g.results[0].Points != 100 {
		t.Fatal("incorrect solo score")
	}
	g.Advance()
	g.Advance()
	if g.phase != "reveal" || len(g.results) != 0 {
		t.Fatal("timeout should not manufacture a look")
	}
}
func TestCritterCoutureAllBriefsAndSizedViews(t *testing.T) {
	players := []string{}
	for i := 0; i < 8; i++ {
		players = append(players, fmt.Sprint(i))
	}
	e, _ := NewCritterCouture(players, 10)
	g := e.(*critterCouture)
	for _, b := range coutureBriefs() {
		g.briefs[0] = b
		coutureValid(t, g)
	}
	for _, p := range players {
		_ = g.Act(p, Action{Kind: "wardrobe_lock", Choices: coutureValid(t, g)})
	}
	if !reflect.DeepEqual(g.Snapshot("").Scores, g.scores) {
		t.Fatal("score projection")
	}
	g.Advance()
	b, _ := json.Marshal(g.Snapshot("0"))
	if len(b) > 12000 {
		t.Fatal("oversized room view")
	}
	b, _ = json.Marshal(g.Snapshot(""))
	if strings.Contains(string(b), "own_id") || strings.Contains(string(b), "author") {
		t.Fatal("spectator vote leaks identity")
	}
	if _, err := NewCritterCouture(append(players, "9"), 0); err == nil {
		t.Fatal("accepted oversized roster")
	}
}
