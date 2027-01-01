package party

import (
	"reflect"
	"testing"
)

func TestPassportMarketSeedAndSoloContracts(t *testing.T) {
	for seed := int64(0); seed < 100; seed++ {
		a, err := NewPassportMarket([]string{"solo"}, seed)
		if err != nil {
			t.Fatal(seed, err)
		}
		b, err := NewPassportMarket([]string{"solo"}, seed)
		if err != nil {
			t.Fatal(err)
		}
		if !reflect.DeepEqual(a.Snapshot("solo"), b.Snapshot("solo")) {
			t.Fatalf("seed %d not reproducible", seed)
		}
		e := a.(*passportMarket)
		contract := e.states["solo"].contract
		if !marketContractPossible(contract, e.markets, nil, passportBudget, 0) {
			t.Fatal("assigned unsolvable contract")
		}
		seen := map[string]bool{}
		for _, market := range e.markets {
			if len(market) != 6 {
				t.Fatal("wrong market size")
			}
			regions := map[string]bool{}
			for _, c := range market {
				if seen[c.ID] || regions[c.Region] || c.Cost < 1 || c.Cost > 3 {
					t.Fatal("invalid market")
				}
				seen[c.ID] = true
				regions[c.Region] = true
			}
		}
		if err := e.Act("solo", Action{Kind: "reserve", Choice: e.markets[0][0].ID, Number: 1}); err == nil {
			t.Fatal("solo priority accepted")
		}
	}
}

func TestPassportMarketPrivacyAndCollision(t *testing.T) {
	engine, err := NewPassportMarket([]string{"a", "b", "c"}, 11)
	if err != nil {
		t.Fatal(err)
	}
	e := engine.(*passportMarket)
	cards := e.markets[0]
	if err = e.Act("not-member", Action{Kind: "reserve", Choice: cards[0].ID}); err == nil {
		t.Fatal("nonmember accepted")
	}
	if err = e.Act("a", Action{Kind: "reserve", Choice: "bad"}); err == nil {
		t.Fatal("bad card accepted")
	}
	if err = e.Act("a", Action{Kind: "reserve", Choice: cards[0].ID, Number: 3}); err == nil {
		t.Fatal("oversized priority accepted")
	}
	if err = e.Act("a", Action{Kind: "reserve", Choice: cards[0].ID, Choices: []string{cards[0].ID}}); err == nil {
		t.Fatal("duplicate backup accepted")
	}
	if err = e.Act("a", Action{Kind: "reserve", Choice: cards[0].ID, Number: 1, Choices: []string{cards[1].ID}}); err != nil {
		t.Fatal(err)
	}
	if err = e.Act("a", Action{Kind: "pass"}); err == nil {
		t.Fatal("double action")
	}
	if e.Ready() {
		t.Fatal("early readiness")
	}
	for _, viewer := range []string{"b", "spectator"} {
		snap := e.Snapshot(viewer)
		if _, ok := snap.Data["yourChoice"]; ok {
			t.Fatal("other selection leaked")
		}
		if _, ok := snap.Data["contracts"]; ok {
			t.Fatal("private contracts revealed early")
		}
		if _, ok := snap.Data["awards"]; ok {
			t.Fatal("awards leaked while playing")
		}
		if viewer == "spectator" {
			if _, ok := snap.Data["contract"]; ok {
				t.Fatal("spectator saw contract")
			}
		}
	}
	// B wins the primary due to higher priority. C owns A's backup as its
	// primary, so A must receive a different affordable reserve.
	if err = e.Act("b", Action{Kind: "reserve", Choice: cards[0].ID, Number: 2}); err != nil {
		t.Fatal(err)
	}
	if err = e.Act("c", Action{Kind: "reserve", Choice: cards[1].ID}); err != nil {
		t.Fatal(err)
	}
	if !e.Ready() {
		t.Fatal("not ready")
	}
	e.Advance()
	if e.Snapshot("a").Phase != "reveal" || e.Ready() {
		t.Fatal("invalid reveal")
	}
	awards := e.Snapshot("a").Data["awards"].([]marketAward)
	if awards[1].Method != "primary" || awards[1].Country.ID != cards[0].ID || awards[1].Spent != cards[0].Cost+2 {
		t.Fatal("priority winner incorrect")
	}
	if awards[2].Method != "primary" || awards[2].Country.ID != cards[1].ID {
		t.Fatal("backup stole primary")
	}
	if awards[0].Method != "reserve" || awards[0].Spent != awards[0].Country.Cost {
		t.Fatal("loser fallback not fair")
	}
	ids := map[string]bool{}
	for _, a := range awards {
		if a.Country == nil || ids[a.Country.ID] {
			t.Fatal("duplicate country allocated")
		}
		ids[a.Country.ID] = true
	}
	if err = e.Act("a", Action{Kind: "pass"}); err == nil {
		t.Fatal("accepted reveal action")
	}
	e.Advance()
	if e.Snapshot("a").Round != 2 || len(e.Snapshot("a").Locked) != 0 {
		t.Fatal("round not reset")
	}
}

func TestPassportMarketSoloLifecycleAndTimeout(t *testing.T) {
	engine, err := NewPassportMarket([]string{"s"}, 21)
	if err != nil {
		t.Fatal(err)
	}
	e := engine.(*passportMarket)
	for i := 0; i < passportRounds; i++ {
		p := e.states["s"]
		chosen := ""
		for _, c := range e.markets[e.round] {
			if c.Cost <= p.budget && marketContractPossible(p.contract, e.markets, append(append([]marketCountry{}, p.collection...), c), p.budget-c.Cost, e.round+1) {
				chosen = c.ID
				break
			}
		}
		if chosen == "" {
			t.Fatal("unachievable solo goal")
		}
		if err = e.Act("s", Action{Kind: "reserve", Choice: chosen}); err != nil || !e.Ready() {
			t.Fatal("solo lock failed", err)
		}
		e.Advance()
		e.Advance()
	}
	s := e.Snapshot("s")
	if s.Phase != "done" || s.Data["won"] != true || s.Scores["s"] != 14 || e.Duration() != 0 {
		t.Fatalf("incorrect result: %#v", s)
	}
	if e.states["s"].budget < 0 {
		t.Fatal("negative budget")
	}
	e.Advance()
	if e.Snapshot("s").Phase != "done" {
		t.Fatal("done not terminal")
	}
	timeout, _ := NewPassportMarket([]string{"s"}, 21)
	for i := 0; i < passportRounds; i++ {
		timeout.Advance()
		timeout.Advance()
	}
	end := timeout.Snapshot("s")
	if end.Data["won"] != false || end.Scores["s"] != 0 || end.Data["budgets"].(map[string]int)["s"] != passportBudget {
		t.Fatal("timeout spent tokens or won")
	}
	if _, err := NewPassportMarket([]string{"x", "x"}, 4); err == nil {
		t.Fatal("duplicate member")
	}
}
