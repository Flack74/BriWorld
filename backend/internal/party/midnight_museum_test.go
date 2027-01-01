package party

import (
	"encoding/json"
	"reflect"
	"strings"
	"testing"
)

func museumPlayers(n int) []string {
	p := []string{"Mira", "Niko", "Tess", "Kai", "Rin", "Sol", "Ash", "Pip"}
	return p[:n]
}
func TestMidnightMuseumPrivacyAndLivePhases(t *testing.T) {
	for _, n := range []int{4, 8} {
		e0, err := NewMidnightMuseum(museumPlayers(n), int64(n))
		if err != nil {
			t.Fatal(err)
		}
		e := e0.(*midnightMuseum)
		witness := ""
		for _, p := range e.players {
			if p != e.thief {
				witness = p
				break
			}
		}
		thiefView := e.Snapshot(e.thief)
		if thiefView.Data["role"] != "thief" || thiefView.Data["secret_object"] != e.target.Name {
			t.Fatal("thief missing brief")
		}
		view := e.Snapshot(witness)
		if view.Data["role"] != "witness" || view.Data["secret_object"] != nil || view.Data["thief"] != nil {
			t.Fatal("witness leaked solution")
		}
		for _, viewer := range []string{"", "not a member"} {
			v := e.Snapshot(viewer)
			for _, key := range []string{"role", "clue", "secret_object", "thief", "target", "own_ballot", "inspect_result"} {
				if _, ok := v.Data[key]; ok {
					t.Fatalf("spectator leak: %s", key)
				}
			}
		}
		// Invalid and duplicate inputs leave state unchanged.
		before := e.Snapshot(witness)
		if e.Act("outsider", Action{Kind: "ready"}) == nil || e.Act(witness, Action{Kind: "vote", Choices: []string{e.thief, e.target.ID}}) == nil || e.Act(witness, Action{Kind: "inspect", Choice: "bad station"}) == nil {
			t.Fatal("bad action accepted")
		}
		if !reflect.DeepEqual(before, e.Snapshot(witness)) {
			t.Fatal("invalid action mutated snapshot")
		}
		// A short Hindi/English statement can legitimately use >160 UTF-8 bytes.
		if err = e.Act(witness, Action{Kind: "statement", Text: strings.Repeat("न", 60)}); err != nil {
			t.Fatal("valid localized statement rejected", err)
		}
		if e.Act(witness, Action{Kind: "statement", Text: "duplicate"}) == nil {
			t.Fatal("duplicate testimony accepted")
		}
		if err = e.Act(witness, Action{Kind: "inspect", Choice: "camera"}); err != nil {
			t.Fatal(err)
		}
		if e.Act(witness, Action{Kind: "inspect", Choice: "ledger"}) == nil {
			t.Fatal("duplicate inspection")
		}
		if err = e.Act(witness, Action{Kind: "share_inspection"}); err != nil {
			t.Fatal(err)
		}
		if e.Act(witness, Action{Kind: "share_inspection"}) == nil {
			t.Fatal("duplicate share")
		}
		for _, p := range e.players {
			if err = e.Act(p, Action{Kind: "pin"}); err != nil {
				t.Fatal(err)
			}
			if e.Act(p, Action{Kind: "pin"}) == nil {
				t.Fatal("duplicate pin")
			}
			if err = e.Act(p, Action{Kind: "ready"}); err != nil {
				t.Fatal(err)
			}
			if e.Act(p, Action{Kind: "statement", Text: "late"}) == nil {
				t.Fatal("locked witness acted")
			}
		}
		if !e.Ready() {
			t.Fatal("investigation not ready")
		}
		e.Advance()
		if e.Snapshot("").Data["stage"] != "vote" {
			t.Fatal("wrong phase")
		}
		for _, p := range e.players {
			choice := []string{e.thief, e.target.ID}
			if err = e.Act(p, Action{Kind: "vote", Choices: choice}); err != nil {
				t.Fatal(err)
			}
			if e.Act(p, Action{Kind: "vote", Choices: choice}) == nil {
				t.Fatal("double vote")
			}
			if _, ok := e.Snapshot("").Data["own_ballot"]; ok {
				t.Fatal("spectator ballot leak")
			}
		}
		if !e.Ready() {
			t.Fatal("ballot not ready")
		}
		e.Advance()
		reveal := e.Snapshot("")
		if reveal.Phase != "reveal" || reveal.Data["caught"] != true || reveal.Data["target"] != e.target.Name || reveal.Scores[witness] != 150 || reveal.Scores[e.thief] != 0 {
			t.Fatalf("unexpected score %+v", reveal)
		}
	}
}

func TestMidnightMuseumTimeoutRotateAndUniqueClues(t *testing.T) {
	e0, err := NewMidnightMuseum(museumPlayers(4), 49)
	if err != nil {
		t.Fatal(err)
	}
	e := e0.(*midnightMuseum)
	used := map[string]bool{}
	for i := 0; i < museumRounds; i++ {
		if used[e.thief] {
			t.Fatal("thief did not rotate")
		}
		used[e.thief] = true
		if strings.Contains(e.clues[e.thief], "places "+e.thief+" outside") {
			t.Fatal("fake clue reveals its author")
		}
		if !strings.Contains(e.clues[e.thief], "The "+e.target.Name+" cabinet did not open.") {
			t.Fatal("fake clue should plant a meaningful false observation")
		}
		// The combined truthful witness observations must exclude every alternative exhibit and witness.
		truth := ""
		for p, c := range e.clues {
			if p != e.thief {
				truth += c + "\n"
			}
		}
		for _, p := range e.players {
			if p != e.thief && !strings.Contains(truth, "places "+p+" outside") {
				t.Fatalf("missing alibi %s", p)
			}
		}
		for _, x := range museumExhibits {
			if x.ID != e.target.ID && !strings.Contains(truth, "The "+x.Name+" cabinet did not open.") {
				t.Fatalf("missing exhibit exclusion %s", x.ID)
			}
		}
		// Timeout on both phases awards nothing; round progresses.
		e.Advance()
		e.Advance()
		if !reflect.DeepEqual(e.Snapshot("").Scores, map[string]int{"Mira": 0, "Niko": 0, "Tess": 0, "Kai": 0}) {
			t.Fatal("timeout points")
		}
		e.Advance()
	}
	if e.Snapshot("").Phase != "done" {
		t.Fatal("game not done")
	}
	b, _ := json.Marshal(e.Snapshot(""))
	if !json.Valid(b) {
		t.Fatal("invalid snapshot")
	}
}
