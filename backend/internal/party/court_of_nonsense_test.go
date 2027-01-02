package party

import (
	"encoding/json"
	"fmt"
	"reflect"
	"strings"
	"testing"
)

func TestCourtOfNonsenseLifecycle(t *testing.T) {
	for _, count := range []int{3, 4, 6, 8} {
		players := make([]string, count)
		for i := range players {
			players[i] = fmt.Sprintf("p%d", i)
		}
		e, err := NewCourtOfNonsense(players, 50)
		if err != nil {
			t.Fatal(err)
		}
		c := e.(*courtOfNonsense)
		roles := map[string]int{}
		for round := 1; round <= len(c.cases); round++ {
			if c.stage != "argument" {
				t.Fatal("wrong stage")
			}
			pub := c.Snapshot("")
			for _, f := range []string{"role", "evidence", "framing", "arguments", "my_argument", "my_vote", "reasons"} {
				if _, ok := pub.Data[f]; ok {
					t.Fatalf("spectator sees %s", f)
				}
			}
			curr := c.cases[c.round-1]
			for i, p := range c.advocates {
				roles[p]++
				own := c.Snapshot(p)
				if !reflect.DeepEqual(own.Data["evidence"], curr.Evidence[i]) {
					t.Fatal("incorrect private evidence")
				}
				if err := c.Act(p, Action{Kind: "argue", Choices: []string{curr.Evidence[i][0], curr.Framing[i][1]}}); err != nil {
					t.Fatal(err)
				}
				if _, ok := c.Snapshot("").Data["arguments"]; ok {
					t.Fatal("argument leaked")
				}
			}
			if !c.Ready() {
				t.Fatal("two advocates not ready")
			}
			c.Advance()
			if c.stage != "vote" || c.Ready() {
				t.Fatal("jury ballot did not wait")
			}
			for _, p := range players {
				if c.role(p) >= 0 {
					continue
				}
				if err := c.Act(p, Action{Kind: "vote", Choice: "A", Number: 1}); err != nil {
					t.Fatal(err)
				}
				if err := c.Act(p, Action{Kind: "vote", Choice: "B", Number: 0}); err == nil {
					t.Fatal("double ballot")
				}
				snap := c.Snapshot(c.advocates[0])
				if _, ok := snap.Data["my_vote"]; ok {
					t.Fatal("jury ballot leaked")
				}
				if _, ok := snap.Data["result"]; ok {
					t.Fatal("vote counts leaked")
				}
			}
			if !c.Ready() {
				t.Fatal("ballots ready count")
			}
			c.Advance()
			if c.phase != "reveal" || c.result.Verdict != "A" || c.result.SideA != count-2 || c.result.SideB != 0 {
				t.Fatal("bad verdict")
			}
			if c.result.Points[c.advocates[0]] != 100 || c.result.Points[c.advocates[1]] != 20 {
				t.Fatal("bad advocate score")
			}
			for _, p := range players {
				if c.role(p) < 0 && c.result.Points[p] != 60 {
					t.Fatal("bad juror score")
				}
			}
			c.Advance()
		}
		if c.phase != "done" {
			t.Fatal("court did not finish")
		}
		for _, p := range players {
			if roles[p] != 2 {
				t.Fatal("advocate rotation not fair")
			}
		}
	}
}
func TestCourtOfNonsenseValidationAndTimeout(t *testing.T) {
	if _, err := NewCourtOfNonsense([]string{"a", "b"}, 1); err == nil {
		t.Fatal("two players allowed")
	}
	if _, err := NewCourtOfNonsense([]string{"a", "a", "b"}, 1); err == nil {
		t.Fatal("duplicate allowed")
	}
	e, _ := NewCourtOfNonsense([]string{"a", "b", "c", "d"}, 3)
	c := e.(*courtOfNonsense)
	curr := c.cases[0]
	for _, a := range []Action{
		{Kind: "argue", Choices: []string{curr.Evidence[1][0], curr.Framing[0][0]}},
		{Kind: "argue", Text: "@player", Choices: []string{curr.Evidence[0][0], curr.Framing[0][0]}},
		{Kind: "vote", Choice: "A"},
		{Kind: "argue", Choices: []string{curr.Evidence[0][0]}},
	} {
		if err := c.Act(c.advocates[0], a); err == nil {
			t.Fatalf("invalid argument accepted %#v", a)
		}
	}
	if err := c.Act("spectator", Action{Kind: "argue"}); err == nil {
		t.Fatal("spectator accepted")
	}
	c.Advance()
	if err := c.Act(c.advocates[0], Action{Kind: "vote", Choice: "A"}); err == nil {
		t.Fatal("advocate ballot")
	}
	c.Advance()
	if c.result.Verdict != "tie" || len(c.result.Votes) != 0 {
		t.Fatal("empty jury did not produce tie")
	}
	if c.scores[c.advocates[0]] != 0 {
		t.Fatal("timeout earned advocate points")
	}
	a, _ := NewCourtOfNonsense([]string{"a", "b", "c", "d"}, 3)
	b, _ := NewCourtOfNonsense([]string{"a", "b", "c", "d"}, 3)
	j1, _ := json.Marshal(a.Snapshot("a"))
	j2, _ := json.Marshal(b.Snapshot("a"))
	if string(j1) != string(j2) {
		t.Fatal("seed mismatch")
	}
}

func TestCourtCustomLinePrivacy(t *testing.T) {
	e, err := NewCourtOfNonsense([]string{"Ada", "Ben", "Cal"}, 17)
	if err != nil {
		t.Fatal(err)
	}
	c := e.(*courtOfNonsense)
	curr := c.cases[0]
	for _, line := range []string{"@Ada", "Ada is the cleverest", "See https://example.com", "This is stupid", "two\nlines", string(make([]byte, 101))} {
		if err := c.Act(c.advocates[0], Action{Kind: "argue", Choices: []string{curr.Evidence[0][0], curr.Framing[0][0]}, Text: line}); err == nil {
			t.Fatalf("unsafe line accepted: %q", line)
		}
	}
	for i, p := range c.advocates {
		line := "Your Honor, this biscuit has an impeccable alibi!"
		if i == 1 {
			line = ""
		}
		if err := c.Act(p, Action{Kind: "argue", Choices: []string{curr.Evidence[i][0], curr.Framing[i][0]}, Text: line}); err != nil {
			t.Fatal(err)
		}
	}
	public := c.Snapshot("")
	if got := public.Data["advocates"].([2]string); got != [2]string{"Counsel A", "Counsel B"} {
		t.Fatal("playing counsel identities leaked")
	}
	if _, ok := public.Data["arguments"]; ok {
		t.Fatal("custom line leaked early")
	}
	c.Advance()
	pub := c.Snapshot("")
	args := pub.Data["arguments"].([]courtArgument)
	if len(args) != 2 || args[0].Custom == "" || args[0].Player != "" || args[1].Player != "" {
		t.Fatal("public closing line not anonymous")
	}
	c.Advance()
	reveal := c.Snapshot("")
	if reveal.Data["advocates"].([2]string) != c.advocates {
		t.Fatal("identities hidden at verdict")
	}
	if reveal.Data["arguments"].([]courtArgument)[0].Player != c.advocates[0] {
		t.Fatal("revealed argument author missing")
	}
}

func TestCourtCaseCorpusAndSeededReplayVariety(t *testing.T) {
	pool := append(append([]courtCase(nil), courtCases...), additionalCourtCases...)
	if len(pool) < 60 {
		t.Fatalf("case corpus too small: %d", len(pool))
	}
	titles := map[string]bool{}
	exhibits := map[string]bool{}
	frames := map[string]bool{}
	for _, c := range pool {
		if titles[c.Title] || c.Title == "" || c.Brief == "" || c.Sides[0] == "" || c.Sides[1] == "" || c.Sides[0] == c.Sides[1] {
			t.Fatalf("invalid or duplicated case: %+v", c)
		}
		titles[c.Title] = true
		for side := 0; side < 2; side++ {
			for _, v := range c.Evidence[side] {
				key := strings.TrimSpace(v)
				if key == "" || len(key) > 160 || exhibits[key] {
					t.Fatalf("invalid or repeated exhibit %q", v)
				}
				exhibits[key] = true
			}
			for _, v := range c.Framing[side] {
				key := strings.TrimSpace(v)
				if key == "" || len(key) > 160 || frames[key] {
					t.Fatalf("invalid or repeated framing %q", v)
				}
				frames[key] = true
			}
		}
	}
	visited := map[string]bool{}
	firstCases := map[string]bool{}
	players := []string{"Ada", "Bert", "Cal", "Dot", "Eve", "Fern", "Gia", "Hoot"}
	for seed := int64(0); seed < 100; seed++ {
		e, err := NewCourtOfNonsense(players, seed)
		if err != nil {
			t.Fatal(err)
		}
		c := e.(*courtOfNonsense)
		again, _ := NewCourtOfNonsense(players, seed)
		if !reflect.DeepEqual(c.cases, again.(*courtOfNonsense).cases) {
			t.Fatal("seed not deterministic")
		}
		seen := map[string]bool{}
		firstCases[c.cases[0].Title] = true
		for _, v := range c.cases {
			if seen[v.Title] {
				t.Fatal("case repeated within match")
			}
			seen[v.Title] = true
			visited[v.Title] = true
			// Each exhibit/framing remains associated with the original side after
			// independent ordering and optional side reversal.
			var original courtCase
			for _, base := range pool {
				if base.Title == v.Title {
					original = base
					break
				}
			}
			for side := 0; side < 2; side++ {
				source := side
				if v.Sides[side] != original.Sides[source] {
					source = 1 - side
				}
				for _, x := range v.Evidence[side] {
					if !courtHas(original.Evidence[source], x) {
						t.Fatal("exhibit crossed sides")
					}
				}
				for _, x := range v.Framing[side] {
					if !courtHas(original.Framing[source], x) {
						t.Fatal("framing crossed sides")
					}
				}
			}
		}
	}
	if len(visited) != len(pool) || len(firstCases) < 40 {
		t.Fatalf("poor replay variety %d/%d distinct first %d", len(visited), len(pool), len(firstCases))
	}
}
func courtHas(a [3]string, x string) bool {
	for _, v := range a {
		if v == x {
			return true
		}
	}
	return false
}
