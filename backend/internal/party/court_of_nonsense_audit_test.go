package party

import (
	"encoding/json"
	"fmt"
	"reflect"
	"strings"
	"testing"
)

func TestCourtRotatesDistinctCounselAndAnonymousReadiness(t *testing.T) {
	for n := 3; n <= 8; n++ {
		names := make([]string, n)
		for i := range names {
			names[i] = fmt.Sprintf("seat%d", i)
		}
		for seed := int64(0); seed < 100; seed++ {
			e, _ := NewCourtOfNonsense(names, seed)
			c := e.(*courtOfNonsense)
			seen := map[string]map[string]bool{}
			roles := map[string]int{}
			firstHalf := map[string]int{}
			for round := 1; round <= n; round++ {
				a, b := c.advocates[0], c.advocates[1]
				if seen[a] == nil {
					seen[a] = map[string]bool{}
				}
				if seen[b] == nil {
					seen[b] = map[string]bool{}
				}
				if seen[a][b] || a == b {
					t.Fatalf("repeated opponent n=%d seed=%d", n, seed)
				}
				seen[a][b] = true
				seen[b][a] = true
				roles[a]++
				roles[b]++
				if round <= n/2 {
					firstHalf[a]++
					firstHalf[b]++
				}
				curr := c.cases[round-1]
				if err := c.Act(a, Action{Kind: "argue", Choices: []string{curr.Evidence[0][0], curr.Framing[0][0]}}); err != nil {
					t.Fatal(err)
				}
				own := c.Snapshot(a)
				if !reflect.DeepEqual(own.Locked, []string{a}) {
					t.Fatal("own lock not restored")
				}
				for _, viewer := range append(append([]string(nil), names...), "") {
					p := c.Snapshot(viewer)
					if viewer != a {
						if len(p.Locked) != 1 || !strings.HasPrefix(p.Locked[0], "sealed:") {
							t.Fatalf("lock reveals opponent: %+v", p.Locked)
						}
					}
					if p.Data["advocates"].([2]string)[0] == a && viewer != a {
						t.Fatal("counsel identity leak")
					}
					for _, jury := range p.Data["jury"].([]string) {
						if !strings.HasPrefix(jury, "Juror ") {
							t.Fatal("jury identity leaked before verdict")
						}
					}
				}
				if err := c.Act(b, Action{Kind: "argue", Choices: []string{curr.Evidence[1][0], curr.Framing[1][0]}}); err != nil {
					t.Fatal(err)
				}
				c.Advance()
				for _, j := range names {
					if c.role(j) >= 0 {
						continue
					}
					if err := c.Act(j, Action{Kind: "vote", Choice: "A", Number: 1}); err != nil {
						t.Fatal(err)
					}
					own := c.Snapshot(j)
					if own.Data["my_vote"] == nil || own.Locked[0] != j {
						t.Fatal("private ballot restore")
					}
				}
				pub := c.Snapshot("")
				for _, lock := range pub.Locked {
					if !strings.HasPrefix(lock, "sealed:") {
						t.Fatal("public ballot lock identity leak")
					}
				}
				for _, arg := range pub.Data["arguments"].([]courtArgument) {
					if arg.Player != "" {
						t.Fatal("argument author leaked")
					}
				}
				c.Advance()
				if c.Snapshot("").Data["advocates"].([2]string) != c.advocates {
					t.Fatal("verdict missing identities")
				}
				c.Advance()
			}
			if c.phase != "done" {
				t.Fatal("not finished")
			}
			for _, p := range names {
				if roles[p] != 2 || len(seen[p]) != 2 {
					t.Fatal("unbalanced court")
				}
				if n%2 == 0 && firstHalf[p] != 1 {
					t.Fatal("one player had two duels before everyone got first opportunity")
				}
			}
		}
	}
	t.Log("600 complete seeded matches checked for 2 distinct opponents per guest, even-roster first-half fairness and per-viewer lock/ballot secrecy")
}
func TestCourtObfuscatedClosingLineAndMalformedAtomicity(t *testing.T) {
	e, _ := NewCourtOfNonsense([]string{"Ada", "Bert", "Cleo"}, 12)
	c := e.(*courtOfNonsense)
	p := c.advocates[0]
	case0 := c.cases[0]
	base := Action{Kind: "argue", Choices: []string{case0.Evidence[0][0], case0.Framing[0][0]}}
	for _, raw := range []string{"Ａｄａ is my ally", "＠Ada", "ｈｔｔｐｓ：／／example.com", "ｓｔｕｐｉｄ", "\n", " " + strings.Repeat(" ", 256), strings.Repeat("界", 86), "A\u200d da", string([]byte{0xff})} {
		a := base
		a.Text = raw
		before, _ := json.Marshal(c.Snapshot(p))
		if c.Act(p, a) == nil {
			t.Fatalf("malformed line accepted: %q", raw)
		}
		after, _ := json.Marshal(c.Snapshot(p))
		if string(before) != string(after) {
			t.Fatal("rejected argument mutated state")
		}
	}
	for _, a := range []Action{{Kind: "argue", Choices: []string{case0.Evidence[1][0], case0.Framing[0][0]}}, {Kind: "argue", Choice: "A", Choices: base.Choices}, {Kind: "argue", Number: 1, Choices: base.Choices}, {Kind: "vote", Choice: "A", Text: "bad"}, {Kind: "weird", Choices: []string{"x"}}} {
		if c.Act(p, a) == nil {
			t.Fatalf("malformed accepted %+v", a)
		}
	}
	if err := c.Act(p, base); err != nil {
		t.Fatal(err)
	}
	if c.Act(p, base) == nil {
		t.Fatal("argument replay accepted")
	}
	c.Advance()
	// Empty counsel may not win; a real jury vote can only target submitted A.
	for _, j := range c.players {
		if c.role(j) < 0 {
			if c.Act(j, Action{Kind: "vote", Choice: "B"}) == nil {
				t.Fatal("absent counsel vote accepted")
			}
			if err := c.Act(j, Action{Kind: "vote", Choice: "A"}); err != nil {
				t.Fatal(err)
			}
		}
	}
	c.Advance()
	if c.result.Verdict != "A" {
		t.Fatal("wrong result")
	}
}

func TestCourtBoundedSnapshotsAndMalformedStorm(t *testing.T) {
	names := []string{"seat0", "seat1", "seat2", "seat3", "seat4", "seat5", "seat6", "seat7"}
	e, _ := NewCourtOfNonsense(names, 44)
	c := e.(*courtOfNonsense)
	curr := c.cases[0]
	for i, p := range c.advocates {
		if err := c.Act(p, Action{Kind: "argue", Choices: []string{curr.Evidence[i][0], curr.Framing[i][0]}, Text: strings.Repeat("x", 100)}); err != nil {
			t.Fatal(err)
		}
	}
	c.Advance()
	juror := ""
	for _, p := range names {
		if c.role(p) < 0 {
			juror = p
			break
		}
	}
	before, _ := json.Marshal(c.Snapshot(juror))
	bad := []Action{{Kind: "vote", Choice: "Z"}, {Kind: "vote", Choice: "A", Number: 4}, {Kind: "vote", Choice: "A", Number: -1}, {Kind: "vote", Choice: "A", Text: "extra"}, {Kind: "vote", Choice: "B", Choices: []string{"extra"}}, {Kind: "argue", Choices: []string{"bad", "bad"}}}
	for i := 0; i < 1000; i++ {
		if c.Act(juror, bad[i%len(bad)]) == nil {
			t.Fatalf("malformed action %+v", bad[i%len(bad)])
		}
	}
	after, _ := json.Marshal(c.Snapshot(juror))
	if string(before) != string(after) {
		t.Fatal("malformed storm changed state")
	}
	maxBytes := 0
	for _, p := range append(append([]string(nil), names...), "") {
		j, _ := json.Marshal(c.Snapshot(p))
		if len(j) > maxBytes {
			maxBytes = len(j)
		}
		if len(j) > 8192 {
			t.Fatalf("oversized snapshot %d", len(j))
		}
	}
	t.Logf("8-seat, two max-length custom arguments: largest personalized state %d bytes", maxBytes)
}

func TestCourtPseudonymsCannotCollideWithSeatNames(t *testing.T) {
	e, _ := NewCourtOfNonsense([]string{"sealed:1", "Ada", "Bert"}, 18)
	c := e.(*courtOfNonsense)
	for _, p := range c.advocates {
		if p != "sealed:1" {
			i := c.role(p)
			curr := c.cases[0]
			if err := c.Act(p, Action{Kind: "argue", Choices: []string{curr.Evidence[i][0], curr.Framing[i][0]}}); err != nil {
				t.Fatal(err)
			}
			break
		}
	}
	for _, v := range c.Snapshot("sealed:1").Locked {
		if v == "sealed:1" {
			t.Fatal("placeholder falsely locked actual player")
		}
	}
}
