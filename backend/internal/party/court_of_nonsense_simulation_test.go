package party

import (
	"fmt"
	"math/rand"
	"testing"
)

func TestCourtTenCompetingPlaythroughs(t *testing.T) {
	outcomes := map[string]bool{}
	caseTitles := map[string]bool{}
	verdicts := map[string]int{}
	totalAbstain, totalNoCase := 0, 0
	for match := 0; match < 10; match++ {
		n := 3 + match%6
		names := make([]string, n)
		for i := range names {
			names[i] = fmt.Sprintf("guest%d", i)
		}
		e, err := NewCourtOfNonsense(names, int64(4200+match))
		if err != nil {
			t.Fatal(err)
		}
		c := e.(*courtOfNonsense)
		rng := rand.New(rand.NewSource(int64(9800 + match)))
		roles := map[string]int{}
		for round := 1; round <= n; round++ {
			curr := c.cases[round-1]
			caseTitles[curr.Title] = true
			qualities := [2]int{}
			for i, p := range c.advocates {
				roles[p]++
				// Timeout one advocate in some cases; both in one case to verify fast tie.
				if (match == 0 && round == 1) || (round == 2 && i == 1 && match%3 == 0) {
					totalNoCase++
					continue
				}
				ei, fi := rng.Intn(3), rng.Intn(3)
				custom := ""
				if rng.Intn(2) == 0 {
					custom = "Your Honor, even the moon deserves an encore."
				}
				if err := c.Act(p, Action{Kind: "argue", Choices: []string{curr.Evidence[i][ei], curr.Framing[i][fi]}, Text: custom}); err != nil {
					t.Fatal(err)
				}
				qualities[i] = 1 + ei + fi
				if custom != "" {
					qualities[i]++
				}
			}
			c.Advance()
			for _, p := range names {
				if c.role(p) >= 0 {
					continue
				}
				if len(c.arguments) == 0 {
					if c.Act(p, Action{Kind: "vote", Choice: "A"}) == nil {
						t.Fatal("no-argument ballot accepted")
					}
					totalAbstain++
					continue
				}
				if rng.Intn(9) == 0 {
					totalAbstain++
					continue
				}
				chosen := 0
				if qualities[0] == 0 {
					chosen = 1
				} else if qualities[1] > 0 && rng.Intn(qualities[0]+qualities[1]) >= qualities[0] {
					chosen = 1
				}
				if qualities[1] == 0 && c.Act(p, Action{Kind: "vote", Choice: "B"}) == nil {
					t.Fatal("unsubmitted argument vote accepted")
				}
				if err := c.Act(p, Action{Kind: "vote", Choice: []string{"A", "B"}[chosen], Number: rng.Intn(3)}); err != nil {
					t.Fatal(err)
				}
			}
			prior := map[string]int{}
			for p, v := range c.scores {
				prior[p] = v
			}
			c.Advance()
			if c.result == nil {
				t.Fatal("missing verdict")
			}
			verdicts[c.result.Verdict]++
			for p, points := range c.result.Points {
				if points < 0 || points > 100 || c.scores[p] != prior[p]+points {
					t.Fatalf("bad score %s %d", p, points)
				}
			}
			if len(c.arguments) == 0 && c.result.Verdict != "tie" {
				t.Fatal("empty case should tie")
			}
			c.Advance()
		}
		if c.phase != "done" {
			t.Fatal("match did not finish")
		}
		for _, p := range names {
			if roles[p] != 2 {
				t.Fatalf("uneven counsel rotation %s:%d", p, roles[p])
			}
		}
		outcomes[fmt.Sprintf("%v", c.scores)] = true
		t.Logf("match %d: %d guests, %d distinct rounds, final %v", match+1, n, n, c.scores)
	}
	if len(outcomes) < 8 || verdicts["A"] == 0 || verdicts["B"] == 0 || verdicts["tie"] == 0 || totalAbstain == 0 || totalNoCase == 0 {
		t.Fatal("insufficient competing scenarios")
	}
	t.Logf("10 complete simulated matches, %d distinct case titles, verdicts %v, %d abstentions, %d counsel timeouts, %d distinct outcomes", len(caseTitles), verdicts, totalAbstain, totalNoCase, len(outcomes))
}
