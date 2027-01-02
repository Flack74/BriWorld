package party

import (
	"encoding/json"
	"fmt"
	"math/rand"
	"reflect"
	"strconv"
	"strings"
	"testing"
)

// Greedy players only know their own supplies and the public called orders,
// not the hidden allocation. Covered calls provide explicit feedback; each chef
// still chooses routes with limited stock and imperfect global information.
func greedyServiceRoute(s *roomService, chef int, useCoverage bool, rng *rand.Rand) []string {
	type need struct {
		chef       int
		ingredient string
	}
	remaining := map[need]int{}
	for _, call := range s.calls {
		target := s.index[call.Player]
		key := need{target, call.Ingredient}
		remaining[key] = 1
		if useCoverage {
			for _, del := range s.deliveriesFor(call.Player) {
				if del.Ingredient == call.Ingredient {
					remaining[key]--
				}
			}
		}
	}
	type option struct {
		unit         int
		target       int
		alternatives int
	}
	assigned := map[int]bool{}
	result := []string{}
	for len(result) < s.waves[s.round-1].Portions {
		options := []option{}
		for unit, stock := range s.supplies[chef] {
			if assigned[unit] {
				continue
			}
			targets := []int{}
			for target := range s.players {
				if remaining[need{target, stock.Ingredient}] > 0 {
					targets = append(targets, target)
				}
			}
			for _, target := range targets {
				options = append(options, option{unit, target, len(targets)})
			}
		}
		if len(options) == 0 {
			break
		}
		least := len(s.players) + 1
		for _, o := range options {
			if o.alternatives < least {
				least = o.alternatives
			}
		}
		shortlist := []option{}
		for _, o := range options {
			if o.alternatives == least {
				shortlist = append(shortlist, o)
			}
		}
		pick := shortlist[rng.Intn(len(shortlist))]
		stock := s.supplies[chef][pick.unit]
		assigned[pick.unit] = true
		remaining[need{pick.target, stock.Ingredient}]--
		result = append(result, stock.ID+":"+strconv.Itoa(pick.target))
	}
	return result
}

func TestRoomServiceCoverageStrategyAudit(t *testing.T) {
	type outcome struct{ correct, waste, total int }
	results := [2]outcome{}
	for n := 2; n <= 8; n++ {
		names := make([]string, n)
		for i := range names {
			names[i] = fmt.Sprintf("chef%d", i)
		}
		for seed := int64(0); seed < 30; seed++ {
			for use := 0; use <= 1; use++ {
				e, _ := NewRoomService(names, 500+seed)
				s := e.(*roomService)
				rng := rand.New(rand.NewSource(9300 + seed))
				for wave := 1; wave <= 4; wave++ {
					for _, p := range names {
						if err := s.Act(p, Action{Kind: "call_all"}); err != nil {
							t.Fatal(err)
						}
					}
					for _, i := range rng.Perm(n) {
						choices := greedyServiceRoute(s, i, use == 1, rng)
						if err := s.Act(names[i], Action{Kind: "dispatch", Choices: choices}); err != nil {
							t.Fatal(err)
						}
					}
					s.Advance()
					for i, p := range names {
						items := s.deliveriesFor(p)
						used := map[string]bool{}
						chosen := []string{}
						for _, ingredient := range s.tickets[i].Recipe {
							for _, item := range items {
								if item.Ingredient == ingredient && !used[item.ID] {
									used[item.ID] = true
									chosen = append(chosen, item.ID)
									break
								}
							}
						}
						if err := s.Act(p, Action{Kind: "plate", Choices: chosen}); err != nil {
							t.Fatal(err)
						}
					}
					s.Advance()
					s.Advance()
				}
				if s.phase != "done" {
					t.Fatal("not finished")
				}
				results[use].correct += s.totalCorrect
				results[use].waste += s.totalWaste
				results[use].total += n * 4
			}
		}
	}
	t.Logf("420 complete strategy matches, blind calls %d/%d perfect waste=%d; coverage-aware %d/%d perfect waste=%d", results[0].correct, results[0].total, results[0].waste, results[1].correct, results[1].total, results[1].waste)
	if results[1].correct <= results[0].correct || results[1].waste >= results[0].waste {
		t.Fatal("coverage did not improve greedy coordination")
	}
}
func TestRoomServiceCoverageAndRejoinPrivacy(t *testing.T) {
	e, _ := NewRoomService([]string{"Ada", "Bert", "Cleo"}, 5)
	s := e.(*roomService)
	route := solveServiceWave(s)
	if err := s.Act("Ada", Action{Kind: "call", Choice: s.tickets[0].Recipe[0]}); err != nil {
		t.Fatal(err)
	}
	if err := s.Act("Ada", Action{Kind: "call_all"}); err != nil {
		t.Fatal(err)
	}
	if s.Act("Ada", Action{Kind: "call_all"}) == nil {
		t.Fatal("duplicate full-ticket call accepted")
	}
	if len(s.calls) != 2 {
		t.Fatal("duplicate call after call_all")
	}
	// Commit one pantry; only public calls should show coverage, never sender
	// supplies, recipient's uncalled needs or private delivery IDs.
	if err := s.Act("Bert", Action{Kind: "dispatch", Choices: route[1]}); err != nil {
		t.Fatal(err)
	}
	pub := s.Snapshot("")
	cov := pub.Data["coverage"].([]serviceCoverage)
	if len(cov) != 2 {
		t.Fatal("coverage reveals uncalled items")
	}
	for _, c := range cov {
		if c.Player != "Ada" {
			t.Fatal("private target exposed")
		}
	}
	for _, k := range []string{"supply", "ticket", "sent", "my_plate", "deliveries"} {
		if pub.Data[k] != nil {
			t.Fatalf("spectator got %s", k)
		}
	}
	rejoin := s.Snapshot("Bert")
	if !reflect.DeepEqual(rejoin.Data["sent"], s.dispatch["Bert"]) {
		t.Fatal("reconnect lost committed tray")
	}
	before, _ := json.Marshal(s.Snapshot("Bert"))
	if err := s.Act("Bert", Action{Kind: "dispatch", Choices: route[1]}); err == nil {
		t.Fatal("resubmission accepted")
	}
	after, _ := json.Marshal(s.Snapshot("Bert"))
	if string(before) != string(after) {
		t.Fatal("replay mutated snapshot")
	}
	// Changed or malformed route cannot partially apply even after initial item.
	first := route[0][0]
	for _, bad := range []Action{{Kind: "dispatch", Choices: []string{first, "bad:1"}}, {Kind: "dispatch", Choices: []string{first, first}}, {Kind: "call_all", Choice: "tomato"}, {Kind: "call_all", Choices: []string{"tomato"}}, {Kind: "dispatch", Choices: []string{strings.Split(first, ":")[0] + ":00"}}, {Kind: "dispatch", Choices: []string{s.supplies[1][0].ID + ":0"}}} {
		baseline, _ := json.Marshal(s.Snapshot("Ada"))
		if s.Act("Ada", bad) == nil {
			t.Fatalf("accepted invalid %+v", bad)
		}
		next, _ := json.Marshal(s.Snapshot("Ada"))
		if string(baseline) != string(next) {
			t.Fatal("partial mutation after rejected action")
		}
	}
}
func TestRoomServiceIdleChefCannotFarmBonus(t *testing.T) {
	// Find deterministic seed where a teammate can complete a plate without a
	// third idle station. Submit both correct and partial orders for active chefs.
	for seed := int64(0); seed < 100; seed++ {
		e, _ := NewRoomService([]string{"Ada", "Bert", "Idle"}, seed)
		s := e.(*roomService)
		routes := solveServiceWave(s)
		for i, p := range []string{"Ada", "Bert"} {
			if err := s.Act(p, Action{Kind: "dispatch", Choices: routes[i]}); err != nil {
				t.Fatal(err)
			}
		}
		// Explicit empty submissions are also idle, not participation.
		s.Act("Idle", Action{Kind: "dispatch"})
		s.Advance()
		for i, p := range []string{"Ada", "Bert"} {
			items := s.deliveriesFor(p)
			chosen := []string{}
			for _, item := range items {
				if serviceHas(s.tickets[i].Recipe, item.Ingredient) {
					chosen = append(chosen, item.ID)
				}
			}
			if err := s.Act(p, Action{Kind: "plate", Choices: chosen}); err != nil {
				t.Fatal(err)
			}
		}
		s.Act("Idle", Action{Kind: "plate"})
		s.Advance()
		if s.totalCorrect > 0 {
			if s.scores["Idle"] != 0 {
				t.Fatal("inactive chef got free score")
			}
			return
		}
	}
	t.Fatal("no suitable seed")
}

func TestRoomServiceBoundedSnapshotsAndMalformedStorm(t *testing.T) {
	names := []string{"chef0", "chef1", "chef2", "chef3", "chef4", "chef5", "chef6", "chef7"}
	e, _ := NewRoomService(names, 99)
	s := e.(*roomService)
	// Reach a five-item pantry wave without exposing hidden routes.
	for i := 0; i < 9; i++ {
		s.Advance()
	}
	if s.round != 4 || s.stage != "dispatch" {
		t.Fatalf("expected finale dispatch got %d %s", s.round, s.stage)
	}
	for _, p := range names {
		if err := s.Act(p, Action{Kind: "call_all"}); err != nil {
			t.Fatal(err)
		}
	}
	routes := solveServiceWave(s)
	for i := 0; i < 7; i++ {
		if err := s.Act(names[i], Action{Kind: "dispatch", Choices: routes[i]}); err != nil {
			t.Fatal(err)
		}
	}
	maxBytes := 0
	for _, p := range append(append([]string(nil), names...), "") {
		j, _ := json.Marshal(s.Snapshot(p))
		if len(j) > maxBytes {
			maxBytes = len(j)
		}
		if len(j) > 8192 {
			t.Fatalf("oversized personalized snapshot %d", len(j))
		}
	}
	t.Logf("8-seat, 24-call/21-portion finale: largest personalized state %d bytes", maxBytes)
	before, _ := json.Marshal(s.Snapshot(names[7]))
	rng := rand.New(rand.NewSource(152))
	malicious := []Action{{Kind: "dispatch", Choices: []string{"no-such-unit:1"}}, {Kind: "call_all", Text: "unexpected"}, {Kind: "call", Choice: "hypothetical"}, {Kind: "dispatch", Number: 2}, {Kind: "plate", Choices: []string{"0-0"}}, {Kind: "unknown"}}
	for i := 0; i < 1000; i++ {
		a := malicious[rng.Intn(len(malicious))]
		if s.Act(names[7], a) == nil {
			t.Fatalf("invalid accepted %+v", a)
		}
	}
	after, _ := json.Marshal(s.Snapshot(names[7]))
	if string(before) != string(after) {
		t.Fatal("malformed storm changed state")
	}
}
