package party

import (
	"reflect"
	"strconv"
	"testing"
)

func TestSignalGardenClusterAndCollisions(t *testing.T) {
	e, err := NewSignalGarden([]string{"Alice", "Bob", "Cara"}, 42)
	if err != nil {
		t.Fatal(err)
	}
	g := e.(*signalGarden)
	for i := range g.board {
		g.board[i] = gardenSymbols[(i+i/gardenSize)%len(gardenSymbols)]
	}
	// A 4-tile connected cluster at the top left; opposite row boundary is not adjacent.
	g.board[0], g.board[1], g.board[6], g.board[7] = "sun", "sun", "sun", "sun"
	g.board[2], g.board[8], g.board[12], g.board[13] = "leaf", "drop", "star", "moon"
	if got := g.cluster(7); !reflect.DeepEqual(got, []int{0, 1, 6, 7}) {
		t.Fatalf("cluster=%v", got)
	}
	if err := g.Act("Alice", Action{Kind: "claim", Choice: "7"}); err != nil {
		t.Fatal(err)
	}
	if err := g.Act("Bob", Action{Kind: "claim", Choice: "0"}); err != nil {
		t.Fatal(err)
	}
	if g.Ready() {
		t.Fatal("not all players locked")
	}
	public := g.Snapshot("Cara")
	if _, ok := public.Data["reveals"]; ok {
		t.Fatal("premature reveals")
	}
	if _, ok := public.Data["own_cluster"]; ok {
		t.Fatal("other player's choice leaked")
	}
	if public.Scores["Alice"] != 0 || len(public.Locked) != 2 {
		t.Fatalf("invalid pre-reveal state %+v", public)
	}
	if err := g.Act("Alice", Action{Kind: "claim", Choice: "7"}); err == nil {
		t.Fatal("duplicate accepted")
	}
	if err := g.Act("Spectator", Action{Kind: "claim", Choice: "7"}); err == nil {
		t.Fatal("spectator accepted")
	}
	g.Advance() // Cara has timed out.
	if g.scores["Alice"] != 20 || g.scores["Bob"] != 20 || g.scores["Cara"] != 0 {
		t.Fatalf("scores=%v", g.scores)
	}
	if !reflect.DeepEqual(g.harvested, []int{0, 1, 6, 7}) {
		t.Fatalf("harvest=%v", g.harvested)
	}
	if g.Snapshot("Cara").Data["reveals"] == nil {
		t.Fatal("missing reveal")
	}
	if err := g.Act("Cara", Action{Kind: "claim", Choice: "7"}); err == nil {
		t.Fatal("action allowed after deadline")
	}
	g.Advance()
	if g.round != 2 || g.phase != "playing" || len(g.choices) != 0 {
		t.Fatal("round did not reset")
	}
}

func TestSignalGardenDeterminismSoloAndValidation(t *testing.T) {
	if _, err := NewSignalGarden(nil, 1); err == nil {
		t.Fatal("empty roster accepted")
	}
	if _, err := NewSignalGarden([]string{"A", "A"}, 1); err == nil {
		t.Fatal("duplicate roster accepted")
	}
	if _, err := NewSignalGarden([]string{"A", "B", "C", "D", "E", "F", "G"}, 1); err == nil {
		t.Fatal("oversize roster accepted")
	}
	a, _ := NewSignalGarden([]string{"Solo"}, 8)
	b, _ := NewSignalGarden([]string{"Solo"}, 8)
	g := a.(*signalGarden)
	for round := 1; round <= gardenRounds; round++ {
		if !reflect.DeepEqual(a.Snapshot("Solo"), b.Snapshot("Solo")) {
			t.Fatalf("round %d nondeterministic", round)
		}
		if err := a.Act("Solo", Action{Kind: "claim", Choice: "-1"}); err == nil {
			t.Fatal("invalid tile accepted")
		}
		choice := ""
		for i := range g.board {
			if len(g.cluster(i)) > 1 {
				choice = strconv.Itoa(i)
				break
			}
		}
		if choice == "" {
			t.Fatal("no legal cluster")
		}
		for _, e := range []Engine{a, b} {
			if err := e.Act("Solo", Action{Kind: "claim", Choice: choice}); err != nil {
				t.Fatal(err)
			}
			if !e.Ready() {
				t.Fatal("solo not ready")
			}
			e.Advance()
			e.Advance()
		}
	}
	if a.Snapshot("Solo").Phase != "done" || a.Snapshot("Solo").Scores["Solo"] <= 0 {
		t.Fatal("solo didn't complete with a score")
	}
}

func TestSignalGardenSoloFeaturedReward(t *testing.T) {
	e, _ := NewSignalGarden([]string{"Solo"}, 1)
	g := e.(*signalGarden)
	for i := range g.board {
		if (i+i/gardenSize)%2 == 0 {
			g.board[i] = "star"
		} else {
			g.board[i] = "moon"
		}
	}
	// Four suns are the biggest group, two leaves win the featured reward.
	g.board[0], g.board[1], g.board[6], g.board[7] = "sun", "sun", "sun", "sun"
	g.board[4], g.board[5] = "leaf", "leaf"
	g.chooseFeatured()
	if g.featured != "leaf" || g.Snapshot("Solo").Data["featured_bonus"] != gardenSoloBonus {
		t.Fatalf("expected eligible challenger, featured=%q", g.featured)
	}
	if err := g.Act("Solo", Action{Kind: "claim", Choice: "5"}); err != nil {
		t.Fatal(err)
	}
	g.Advance()
	if g.scores["Solo"] != 45 || g.reveals[0].Bonus != 25 || g.reveals[0].Points != 45 {
		t.Fatalf("incorrect bonus or scoring: %+v", g.reveals)
	}
	g.Advance()
	found := false
	for i, symbol := range g.board {
		if symbol == g.featured && len(g.cluster(i)) >= 2 {
			found = true
		}
	}
	if !found {
		t.Fatal("featured symbol missing a valid move after refill")
	}
}

func TestSignalGardenSoloNoRewardForOtherClaimsOrTimeout(t *testing.T) {
	garden, _ := NewSignalGarden([]string{"Solo"}, 12)
	g := garden.(*signalGarden)
	g.featured = "leaf"
	g.board[0], g.board[1] = "sun", "sun"
	n := len(g.cluster(0))
	if err := g.Act("Solo", Action{Kind: "claim", Choice: "0"}); err != nil {
		t.Fatal(err)
	}
	g.Advance()
	if g.scores["Solo"] != n*10 || g.reveals[0].Bonus != 0 {
		t.Fatal("nonfeatured claim got bonus")
	}
	g.Advance()
	g.Advance()
	if g.reveals[0].Bonus != 0 || g.reveals[0].Points != 0 {
		t.Fatal("timeout got a reward")
	}
	multi, _ := NewSignalGarden([]string{"A", "B"}, 12)
	if _, exists := multi.Snapshot("A").Data["featured_symbol"]; exists {
		t.Fatal("multiplayer has solo reward")
	}
}

func TestSignalGardenFeaturedAlwaysSolvable(t *testing.T) {
	for seed := int64(0); seed < 100; seed++ {
		e, _ := NewSignalGarden([]string{"Solo"}, seed)
		g := e.(*signalGarden)
		for round := 1; round <= gardenRounds; round++ {
			move := -1
			for i, symbol := range g.board {
				if symbol == g.featured && len(g.cluster(i)) >= 2 {
					move = i
					break
				}
			}
			if move < 0 {
				t.Fatalf("unsolvable seed %d round %d", seed, round)
			}
			if err := g.Act("Solo", Action{Kind: "claim", Choice: strconv.Itoa(move)}); err != nil {
				t.Fatal(err)
			}
			g.Advance()
			if g.reveals[0].Bonus != gardenSoloBonus {
				t.Fatal("missing bonus")
			}
			g.Advance()
		}
	}
}

func TestGardenTimeoutSerializesEmptyCells(t *testing.T) {
	e, err := NewSignalGarden([]string{"Alice", "Bob"}, 42)
	if err != nil {
		t.Fatal(err)
	}
	e.Advance()
	reveals := e.Snapshot("Alice").Data["reveals"].([]gardenReveal)
	for _, r := range reveals {
		if r.Cells == nil || len(r.Cells) != 0 {
			t.Fatal("missing claim must be an empty array")
		}
	}
	if e.Snapshot("Alice").Data["harvested"].([]int) == nil {
		t.Fatal("harvested must be an empty array")
	}
}
