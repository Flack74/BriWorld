package party

import (
	"encoding/json"
	"reflect"
	"testing"
)

func TestAtlasDispatchSeedAndSolvability(t *testing.T) {
	optimalLabels := map[string]bool{}
	variants := map[string]bool{}
	for seed := int64(0); seed < 50; seed++ {
		first, err := NewAtlasDispatch([]string{"solo"}, seed)
		if err != nil {
			t.Fatal(seed, err)
		}
		second, err := NewAtlasDispatch([]string{"solo"}, seed)
		if err != nil {
			t.Fatal(err)
		}
		if !reflect.DeepEqual(first.Snapshot("solo"), second.Snapshot("solo")) {
			t.Fatalf("seed %d is not deterministic", seed)
		}
		e := first.(*atlasDispatch)
		for _, m := range e.missions {
			variants[m.start+"|"+m.destination+"|"+m.checkpoint+"|"+m.closed[0]+"|"+m.closed[1]] = true
			bestFuel := 1 << 30
			var best string
			for _, r := range m.routes {
				if ok, _ := dispatchRouteResult(m, r); ok && m.costs[r.ID] < bestFuel {
					bestFuel = m.costs[r.ID]
					best = r.ID
				}
			}
			if best == "" {
				t.Fatal("unsolvable mission")
			}
			optimalLabels[best] = true
		}
	}
	if len(variants) < 12 {
		t.Fatalf("too few diverse missions: %d", len(variants))
	}
	if len(optimalLabels) < 3 {
		t.Fatalf("predictable label: %v", optimalLabels)
	}
}

func TestAtlasDispatchPrivateBriefsAndReady(t *testing.T) {
	engine, err := NewAtlasDispatch([]string{"alice", "bob"}, 42)
	if err != nil {
		t.Fatal(err)
	}
	e := engine.(*atlasDispatch)
	a, b := e.Snapshot("alice"), e.Snapshot("bob")
	if reflect.DeepEqual(a.Data["brief"], b.Data["brief"]) {
		t.Fatal("roles not differentiated")
	}
	if _, ok := e.Snapshot("spectator").Data["brief"]; ok {
		t.Fatal("spectator received private briefing")
	}
	if err := e.Act("spectator", Action{Kind: "route", Choice: "A"}); err == nil {
		t.Fatal("spectator voted")
	}
	if err := e.Act("alice", Action{Kind: "route", Choice: "bad"}); err == nil {
		t.Fatal("invalid route accepted")
	}
	if err := e.Act("alice", Action{Kind: "share"}); err != nil {
		t.Fatal(err)
	}
	if err := e.Act("alice", Action{Kind: "share"}); err == nil {
		t.Fatal("duplicate brief accepted")
	}
	shared := e.Snapshot("bob").Data["sharedBriefs"].(map[string]dispatchBrief)
	if len(shared) != 1 || len(shared["alice"].Clues) == 0 {
		t.Fatal("shared clue unavailable")
	}
	if err := e.Act("alice", Action{Kind: "route", Choice: "A"}); err != nil {
		t.Fatal(err)
	}
	if err := e.Act("alice", Action{Kind: "route", Choice: "B"}); err == nil {
		t.Fatal("double vote")
	}
	if e.Ready() {
		t.Fatal("premature readiness")
	}
	if _, ok := e.Snapshot("bob").Data["yourChoice"]; ok {
		t.Fatal("other player's choice leaked")
	}
	encoded, _ := json.Marshal(e.Snapshot("bob"))
	if reflect.DeepEqual(encoded, []byte{}) {
		t.Fatal("invalid snapshot JSON")
	}
	if err := e.Act("bob", Action{Kind: "route", Choice: "B"}); err != nil {
		t.Fatal(err)
	}
	if !e.Ready() {
		t.Fatal("both votes should be ready")
	}
	e.Advance()
	result := e.Snapshot("bob").Data["result"].(*dispatchReveal)
	if result.Selected != "A" || result.Votes["bob"] != "B" {
		t.Fatalf("captain tie-break failed: %#v", result)
	}
	if e.Ready() || e.Snapshot("bob").Phase != "reveal" {
		t.Fatal("invalid reveal state")
	}
	if err := e.Act("bob", Action{Kind: "route", Choice: "A"}); err == nil {
		t.Fatal("reveal action accepted")
	}
	e.Advance()
	if len(e.Snapshot("alice").Locked) != 0 || e.Snapshot("alice").Round != 2 {
		t.Fatal("round not reset")
	}
	if len(e.Snapshot("alice").Data["sharedBriefs"].(map[string]dispatchBrief)) != 0 {
		t.Fatal("old briefs carried forward")
	}
}

func TestAtlasDispatchCompleteAndTimeout(t *testing.T) {
	engine, err := NewAtlasDispatch([]string{"solo"}, 7)
	if err != nil {
		t.Fatal(err)
	}
	e := engine.(*atlasDispatch)
	for i := 0; i < atlasMissionCount; i++ {
		m := e.missions[e.round]
		bestFuel := 1 << 30
		id := ""
		for _, r := range m.routes {
			if ok, _ := dispatchRouteResult(m, r); ok && m.costs[r.ID] < bestFuel {
				bestFuel = m.costs[r.ID]
				id = r.ID
			}
		}
		if err := e.Act("solo", Action{Kind: "route", Choice: id}); err != nil || !e.Ready() {
			t.Fatal("solo should be ready", err)
		}
		e.Advance()
		if !e.reveal.Success || e.reveal.Earned != 5 {
			t.Fatal("optimal route not rewarded")
		}
		e.Advance()
	}
	s := e.Snapshot("solo")
	if s.Phase != "done" || s.Data["won"] != true || s.Scores["solo"] != 15 || e.Duration() != 0 {
		t.Fatalf("bad final: %#v", s)
	}
	e.Advance()
	if e.Snapshot("solo").Phase != "done" {
		t.Fatal("done not terminal")
	}

	timeout, _ := NewAtlasDispatch([]string{"solo"}, 7)
	for i := 0; i < atlasMissionCount; i++ {
		timeout.Advance()
		timeout.Advance()
	}
	if timeout.Snapshot("solo").Data["won"] != false {
		t.Fatal("timeout must not win")
	}
	if _, err := NewAtlasDispatch([]string{"x", "x"}, 4); err == nil {
		t.Fatal("duplicate members accepted")
	}
	if _, err := NewAtlasDispatch(nil, 4); err == nil {
		t.Fatal("empty room accepted")
	}
}
