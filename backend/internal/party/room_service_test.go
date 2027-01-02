package party

import (
	"encoding/json"
	"fmt"
	"reflect"
	"sort"
	"strconv"
	"strings"
	"testing"
)

func TestRoomServicePerfectWavesAndPrivacy(t *testing.T) {
	for _, count := range []int{2, 3, 6, 8} {
		players := make([]string, count)
		for i := range players {
			players[i] = fmt.Sprintf("chef%d", i)
		}
		eng, err := NewRoomService(players, 42)
		if err != nil {
			t.Fatal(err)
		}
		s := eng.(*roomService)
		for round := 1; round <= s.total; round++ {
			if s.stage != "dispatch" || s.Snapshot("").Phase != "playing" || s.round != round {
				t.Fatalf("bad wave start: %+v", s)
			}
			public := s.Snapshot("")
			for _, field := range []string{"ticket", "supply", "deliveries", "sent", "my_plate"} {
				if _, ok := public.Data[field]; ok {
					t.Fatalf("spectator got %s", field)
				}
			}
			routes := solveServiceWave(s)
			portions := s.waves[round-1].Portions
			if len(routes) != count {
				t.Fatal("unsolvable wave")
			}
			for i, p := range players {
				mine := s.Snapshot(p)
				if got := mine.Data["ticket"].(serviceTicket); !reflect.DeepEqual(got, s.tickets[i]) {
					t.Fatal("private ticket mismatch")
				}
				for _, ingredient := range s.tickets[i].Recipe {
					if err := s.Act(p, Action{Kind: "call", Choice: ingredient}); err != nil {
						t.Fatal(err)
					}
					if err := s.Act(p, Action{Kind: "call", Choice: ingredient}); err == nil {
						t.Fatal("repeat call accepted")
					}
				}
				if len(routes[i]) != portions {
					t.Fatalf("pantry %d has no complete route", i)
				}
				if err := s.Act(p, Action{Kind: "dispatch", Choices: routes[i]}); err != nil {
					t.Fatal(err)
				}
				if err := s.Act(p, Action{Kind: "dispatch", Choices: routes[i]}); err == nil {
					t.Fatal("repeat dispatch")
				}
			}
			if !s.Ready() {
				t.Fatal("all dispatched but not ready")
			}
			s.Advance()
			if s.stage != "plate" || s.Ready() {
				t.Fatal("plate stage did not wait")
			}
			for _, p := range players {
				items := s.deliveriesFor(p)
				if len(items) != portions {
					t.Fatalf("want %d deliveries got %d", portions, len(items))
				}
				ids := []string{}
				for _, item := range items {
					ids = append(ids, item.ID)
				}
				if err := s.Act(p, Action{Kind: "plate", Choices: ids}); err != nil {
					t.Fatal(err)
				}
			}
			if _, ok := s.Snapshot("").Data["my_plate"]; ok {
				t.Fatal("spectator sees plate before reveal")
			}
			if !s.Ready() {
				t.Fatal("plates should be ready")
			}
			s.Advance()
			if got := s.Snapshot("").Phase; got != "reveal" {
				t.Fatalf("not reveal: %s", got)
			}
			for _, p := range players {
				if s.scores[p] != 100*round {
					t.Fatalf("unexpected score: %v", s.scores)
				}
			}
			if s.totalCorrect != round*count || s.totalWaste != 0 {
				t.Fatalf("bad aggregate stats: %d / %d", s.totalCorrect, s.totalWaste)
			}
			s.Advance()
		}
		if s.phase != "done" {
			t.Fatal("game should finish")
		}
		s.Advance()
		if s.scores[players[0]] != 100*s.total {
			t.Fatal("score changed after done")
		}
	}
}

func TestRoomServiceTimeoutAndValidation(t *testing.T) {
	if _, err := NewRoomService([]string{"x"}, 3); err == nil {
		t.Fatal("solo accepted")
	}
	if _, err := NewRoomService([]string{"x", "x"}, 3); err == nil {
		t.Fatal("duplicate accepted")
	}
	e, _ := NewRoomService([]string{"a", "b"}, 3)
	s := e.(*roomService)
	supply := s.supplies[0][0].ID
	for _, a := range []Action{
		{Kind: "dispatch", Choices: []string{supply + ":8"}},
		{Kind: "dispatch", Choices: []string{supply + ":0", supply + ":1"}},
		{Kind: "dispatch", Choices: []string{s.supplies[1][0].ID + ":0"}},
		{Kind: "dispatch", Choices: []string{supply + ":00"}},
		{Kind: "dispatch", Choices: []string{supply + ":0", s.supplies[0][1].ID + ":0", s.supplies[0][2].ID + ":0"}},
		{Kind: "call", Choice: "made up"},
		{Kind: "plate", Choices: []string{supply}},
	} {
		if err := s.Act("a", a); err == nil {
			t.Fatalf("accepted invalid action: %#v", a)
		}
	}
	if err := s.Act("spectator", Action{Kind: "dispatch"}); err == nil {
		t.Fatal("spectator act accepted")
	}
	s.Advance()
	if len(s.deliveriesFor("a")) != 0 {
		t.Fatal("timeout created phantom item")
	}
	if err := s.Act("a", Action{Kind: "plate", Choices: []string{supply}}); err == nil {
		t.Fatal("phantom portion allowed")
	}
	s.Advance()
	for _, p := range s.players {
		if s.scores[p] != 0 {
			t.Fatal("missing plate earned points")
		}
	}
	s.Advance()
	if s.round != 2 || s.stage != "dispatch" {
		t.Fatal("timeout did not advance")
	}
	// Verify deterministic shuffle for the same seed and no private data
	// in empty/unknown viewer snapshots.
	q, _ := NewRoomService([]string{"a", "b"}, 3)
	r, _ := NewRoomService([]string{"a", "b"}, 3)
	j1, _ := json.Marshal(q.Snapshot("a"))
	j2, _ := json.Marshal(r.Snapshot("a"))
	if string(j1) != string(j2) {
		t.Fatal("non-deterministic seed")
	}
	if _, ok := q.Snapshot("unknown").Data["supply"]; ok {
		t.Fatal("unknown got pantry")
	}
}

// Independent flow solver: source -> pantry(cap k) -> every portion(cap 1)
// -> each matching private ticket requirement(cap 1) -> sink. No knowledge of
// generator routing or decoys is needed to find a valid coordination solution.
func solveServiceWave(s *roomService) [][]string {
	n, k := len(s.players), len(s.tickets[0].Recipe)
	type unit struct {
		chef int
		item serviceSupply
	}
	type need struct {
		chef       int
		ingredient string
	}
	units := []unit{}
	needs := []need{}
	for i := range s.players {
		for _, item := range s.supplies[i] {
			units = append(units, unit{i, item})
		}
		for _, ingredient := range s.tickets[i].Recipe {
			needs = append(needs, need{i, ingredient})
		}
	}
	pantryBase := 1
	unitBase := pantryBase + n
	needBase := unitBase + len(units)
	sink := needBase + len(needs)
	caps := make([][]int, sink+1)
	for i := range caps {
		caps[i] = make([]int, sink+1)
	}
	for i := range s.players {
		caps[0][pantryBase+i] = k
	}
	for i, u := range units {
		caps[pantryBase+u.chef][unitBase+i] = 1
		for j, v := range needs {
			if u.item.Ingredient == v.ingredient {
				caps[unitBase+i][needBase+j] = 1
			}
		}
	}
	for i := range needs {
		caps[needBase+i][sink] = 1
	}
	flow := 0
	for {
		prev := make([]int, sink+1)
		for i := range prev {
			prev[i] = -1
		}
		prev[0] = 0
		q := []int{0}
		for len(q) > 0 && prev[sink] < 0 {
			a := q[0]
			q = q[1:]
			for b, cap := range caps[a] {
				if cap > 0 && prev[b] < 0 {
					prev[b] = a
					q = append(q, b)
				}
			}
		}
		if prev[sink] < 0 {
			break
		}
		for b := sink; b != 0; {
			a := prev[b]
			caps[a][b]--
			caps[b][a]++
			b = a
		}
		flow++
	}
	if flow != n*k {
		return nil
	}
	routes := make([][]string, n)
	for i, u := range units {
		for j, v := range needs {
			if caps[needBase+j][unitBase+i] > 0 {
				routes[u.chef] = append(routes[u.chef], u.item.ID+":"+strconv.Itoa(v.chef))
			}
		}
	}
	return routes
}
func TestRoomServiceMenuVarietyAndSolvability(t *testing.T) {
	recipes := map[string]bool{}
	names := map[string]bool{}
	for _, pool := range [][]serviceRecipe{servicePairMenu, serviceTripleMenu} {
		for _, r := range pool {
			copyR := append([]string(nil), r.Ingredients...)
			sort.Strings(copyR)
			key := strings.Join(copyR, ",")
			if recipes[key] || names[r.Name] || r.Name == "" {
				t.Fatalf("duplicate dish %+v", r)
			}
			recipes[key] = true
			names[r.Name] = true
			for i, v := range copyR {
				if !serviceHas(serviceIngredients, v) || (i > 0 && copyR[i-1] == v) {
					t.Fatalf("invalid recipe ingredient %+v", r)
				}
			}
		}
	}
	if len(recipes) < 64 {
		t.Fatalf("menu too small: %d", len(recipes))
	}
	for count := 2; count <= 8; count++ {
		players := make([]string, count)
		for i := range players {
			players[i] = fmt.Sprintf("chef%d", i)
		}
		for seed := int64(0); seed < 40; seed++ {
			e, err := NewRoomService(players, seed)
			if err != nil {
				t.Fatal(err)
			}
			s := e.(*roomService)
			seenDish, seenGuest, seenWave := map[string]bool{}, map[string]bool{}, map[string]bool{}
			for round := 1; round <= s.total; round++ {
				w := s.waves[round-1]
				want := 2
				if round >= 3 {
					want = 3
				}
				if seenWave[w.Name] || w.Portions != want {
					t.Fatalf("bad wave %+v", w)
				}
				seenWave[w.Name] = true
				for i, ticket := range s.tickets {
					if seenDish[ticket.Dish] || seenGuest[ticket.Guest] || len(ticket.Recipe) != w.Portions || len(s.supplies[i]) != w.Portions+w.Decoys {
						t.Fatalf("bad ticket %+v", ticket)
					}
					seenDish[ticket.Dish] = true
					seenGuest[ticket.Guest] = true
				}
				routes := solveServiceWave(s)
				if len(routes) != count {
					t.Fatalf("unsolvable %d players seed %d wave %d", count, seed, round)
				}
				for i, p := range players {
					if err := s.Act(p, Action{Kind: "dispatch", Choices: routes[i]}); err != nil {
						t.Fatal(err)
					}
				}
				s.Advance()
				for _, p := range players {
					ids := []string{}
					for _, item := range s.deliveriesFor(p) {
						ids = append(ids, item.ID)
					}
					if err := s.Act(p, Action{Kind: "plate", Choices: ids}); err != nil {
						t.Fatal(err)
					}
				}
				s.Advance()
				for _, result := range s.results {
					if !result.Correct || result.Waste != 0 || result.Points != 100 {
						t.Fatalf("imperfect solver result: %+v", result)
					}
				}
				s.Advance()
			}
			if s.totalCorrect != 4*count || s.totalWaste != 0 {
				t.Fatal("bad aggregate")
			}
		}
	}
}
