package party

import (
	"math/bits"
	"math/rand"
	"reflect"
	"strconv"
	"testing"
)

func TestCasebookPuzzleEveryBudgetPathUnique(t *testing.T) {
	assignments := caseAssignments()
	for seed := int64(0); seed < 250; seed++ {
		rng := rand.New(rand.NewSource(seed))
		for _, theme := range caseThemes {
			p := newCasePuzzle(rng, theme)
			pub := caseSolve(p.public, assignments)
			if !caseTargetAmbiguous(pub, assignments, p.target) {
				t.Fatalf("seed %d: public answers too much", seed)
			}
			for i := 0; i < len(p.hidden); i++ {
				for j := i + 1; j < len(p.hidden); j++ {
					for k := j + 1; k < len(p.hidden); k++ {
						facts := append(append([]caseFact(nil), p.public...), p.hidden[i], p.hidden[j], p.hidden[k])
						mask := caseSolve(facts, assignments)
						if bits.OnesCount64(mask) != 1 {
							t.Fatalf("seed %d: insufficient clues %d %d %d: %d", seed, i, j, k, bits.OnesCount64(mask))
						}
						if assignments[bits.TrailingZeros64(mask)] != p.answer {
							t.Fatalf("seed %d: wrong solution", seed)
						}
					}
				}
			}
		}
	}
}
func TestCasebookSelectiveEvidenceAndReveal(t *testing.T) {
	e, err := NewCasebook([]string{"A", "B"}, 17)
	if err != nil {
		t.Fatal(err)
	}
	c := e.(*casebook)
	if !reflect.DeepEqual(c.Snapshot("A").Data["evidence"], c.Snapshot("B").Data["evidence"]) {
		t.Fatal("initial evidence differs")
	}
	if err := c.Act("A", Action{Kind: "inspect", Choice: "0"}); err != nil {
		t.Fatal(err)
	}
	a, b := c.Snapshot("A"), c.Snapshot("B")
	if a.Data["evidence"].([]caseEvidenceCard)[0].Text == "" || b.Data["evidence"].([]caseEvidenceCard)[0].Text != "" {
		t.Fatal("evidence secrecy broken")
	}
	if _, ok := b.Data["solution"]; ok {
		t.Fatal("solution leaked")
	}
	if err := c.Act("A", Action{Kind: "inspect", Choice: "0"}); err == nil {
		t.Fatal("duplicate card accepted")
	}
	if err := c.Act("B", Action{Kind: "deduce", Choices: []string{"unknown", "unknown"}}); err == nil {
		t.Fatal("invalid deduction accepted")
	}
	if err := c.Act("Spectator", Action{Kind: "inspect", Choice: "0"}); err == nil {
		t.Fatal("spectator accepted")
	}
	for i := 1; i < caseTokens; i++ {
		if err := c.Act("A", Action{Kind: "inspect", Choice: strconv.Itoa(i)}); err != nil {
			t.Fatal(err)
		}
	}
	if err := c.Act("A", Action{Kind: "inspect", Choice: "4"}); err == nil {
		t.Fatal("extra token accepted")
	}
	d := c.solution()
	act := Action{Kind: "deduce", Choices: []string{d.Suspect, d.Place}}
	if err := c.Act("A", act); err != nil {
		t.Fatal(err)
	}
	if c.Ready() {
		t.Fatal("other player hasn't locked")
	}
	if _, ok := c.Snapshot("B").Data["own_deduction"]; ok {
		t.Fatal("deduction leaked")
	}
	if c.Snapshot("B").Scores["A"] != 0 {
		t.Fatal("score leaked before reveal")
	}
	if err := c.Act("A", act); err == nil {
		t.Fatal("duplicate deduction accepted")
	}
	if err := c.Act("B", act); err != nil {
		t.Fatal(err)
	}
	if !c.Ready() {
		t.Fatal("both locked but not ready")
	}
	c.Advance()
	if c.scores["A"] != 100 || c.scores["B"] != 130 {
		t.Fatalf("scores=%v", c.scores)
	}
	if !reflect.DeepEqual(c.Snapshot("B").Data["solution"], d) {
		t.Fatal("solution absent at reveal")
	}
	if err := c.Act("A", act); err == nil {
		t.Fatal("action accepted in reveal")
	}
	c.Advance()
	if c.round != 2 || len(c.opened["A"]) != 0 || len(c.deductions) != 0 || c.phase != "playing" {
		t.Fatal("next case not reset")
	}
}
func TestCasebookSoloDeterministicTimeout(t *testing.T) {
	if _, err := NewCasebook(nil, 0); err == nil {
		t.Fatal("empty roster accepted")
	}
	a, _ := NewCasebook([]string{"Solo"}, 34)
	b, _ := NewCasebook([]string{"Solo"}, 34)
	for round := 1; round <= caseRounds; round++ {
		if !reflect.DeepEqual(a.Snapshot("Solo"), b.Snapshot("Solo")) {
			t.Fatal("non-deterministic puzzle")
		}
		if a.Ready() {
			t.Fatal("unanswered puzzle ready")
		}
		a.Advance()
		b.Advance()
		a.Advance()
		b.Advance()
	}
	if a.Snapshot("Solo").Phase != "done" || a.Snapshot("Solo").Scores["Solo"] != 0 {
		t.Fatal("timeout should complete without points")
	}
}
