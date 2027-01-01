package party

import (
	"reflect"
	"sort"
	"testing"
)

func TestGhostlightHotelPrivacyAndCompleteService(t *testing.T) {
	for _, n := range []int{4, 8} {
		e0, err := NewGhostlightHotel(museumPlayers(n), int64(n)+8)
		if err != nil {
			t.Fatal(err)
		}
		e := e0.(*ghostlightHotel)
		// Each request starts one move away from a unique unoccupied target.
		seen := map[int]bool{}
		for _, r := range e.requests {
			if !HotelAdjacent(e.props[e.propIndex(r.Prop)].Cell, r.Target) || e.occupied(r.Target) >= 0 || seen[r.Target] {
				t.Fatalf("unsolvable request %+v", r)
			}
			seen[r.Target] = true
		}
		witness := ""
		for _, p := range e.players {
			if p != e.prankster {
				witness = p
				break
			}
		}
		w := e.Snapshot(witness)
		if w.Data["role"] != "bellhop" || w.Data["request"] == nil || w.Data["prankster"] != nil {
			t.Fatal("bad bellhop projection")
		}
		p := e.Snapshot(e.prankster)
		if p.Data["role"] != "prankster" || p.Data["request"] != nil {
			t.Fatal("bad prankster projection")
		}
		for _, name := range []string{"", "outsider"} {
			for _, k := range []string{"role", "request", "prankster", "own_plan", "note", "own_vote", "prank_used"} {
				if _, ok := e.Snapshot(name).Data[k]; ok {
					t.Fatalf("leaked %s", k)
				}
			}
		}
		req := e.requests[witness]
		before := e.Snapshot("")
		if e.Act(witness, Action{Kind: "prank", Choice: req.Prop, Number: req.Target}) == nil || e.Act("outsider", Action{Kind: "wait"}) == nil || e.Act(witness, Action{Kind: "move", Choice: req.Prop, Number: 99}) == nil {
			t.Fatal("invalid move accepted")
		}
		if !reflect.DeepEqual(before, e.Snapshot("")) {
			t.Fatal("invalid move changed public state")
		}
		// Move all requests, with no sabotage. Plans are private until the shared bell.
		for _, player := range e.players {
			r, ok := e.requests[player]
			a := Action{Kind: "wait"}
			if ok {
				a = Action{Kind: "move", Choice: r.Prop, Number: r.Target}
			}
			if err = e.Act(player, a); err != nil {
				t.Fatal(err)
			}
			if e.Act(player, a) == nil {
				t.Fatal("double action")
			}
			if _, ok := e.Snapshot("").Data["own_plan"]; ok {
				t.Fatal("plan leak")
			}
			if e.fulfilledRequests() != 0 {
				t.Fatal("board changed before round resolution")
			}
		}
		if !e.Ready() {
			t.Fatal("plans not ready")
		}
		e.Advance()
		if !sort.StringsAreSorted(e.log[1:]) {
			t.Fatal("public service logs reveal player resolution order")
		}
		if e.fulfilledRequests() != n-1 {
			t.Fatal("valid parallel plans didn't resolve")
		}
		for i := 1; i < hotelTurns; i++ {
			for _, player := range e.players {
				a := Action{Kind: "wait"}
				if i == 1 && player == witness {
					a = Action{Kind: "inspect", Number: 0}
				}
				if err = e.Act(player, a); err != nil {
					t.Fatal(err)
				}
			}
			e.Advance()
		}
		if e.stage != "deduction" || e.privateNotes[witness] == "" {
			t.Fatal("deduction or inspection missing")
		}
		if err = e.Act(witness, Action{Kind: "share_note"}); err != nil {
			t.Fatal(err)
		}
		if e.Act(witness, Action{Kind: "share_note"}) == nil {
			t.Fatal("duplicate report")
		}
		for _, player := range e.players {
			if err = e.Act(player, Action{Kind: "vote", Choice: e.prankster}); err != nil {
				t.Fatal(err)
			}
		}
		e.Advance()
		if !e.caught || e.Snapshot("").Scores[witness] != 170 || e.Snapshot("").Scores[e.prankster] != 0 || e.phase != "reveal" {
			t.Fatalf("wrong scores %+v", e.Snapshot(""))
		}
	}
}

func TestGhostlightHotelConflictsPrankAndTimeout(t *testing.T) {
	e0, err := NewGhostlightHotel(museumPlayers(8), 37)
	if err != nil {
		t.Fatal(err)
	}
	e := e0.(*ghostlightHotel)
	seenRoles := map[string]bool{}
	for round := 1; round <= hotelRounds; round++ {
		if seenRoles[e.prankster] {
			t.Fatal("role repeated")
		}
		seenRoles[e.prankster] = true
		// Prank can swap occupied adjacent tile (or move to empty), with no overlap.
		prop := e.props[0]
		to := -1
		for i := 0; i < 16; i++ {
			if HotelAdjacent(prop.Cell, i) {
				to = i
				break
			}
		}
		if err = e.Act(e.prankster, Action{Kind: "prank", Choice: prop.ID, Number: to}); err != nil {
			t.Fatal(err)
		}
		e.Advance()
		if !e.pranked || e.props[e.propIndex(prop.ID)].Cell != to {
			t.Fatal("prank not resolved")
		}
		if e.Act(e.prankster, Action{Kind: "prank", Choice: prop.ID, Number: prop.Cell}) == nil {
			t.Fatal("double prank")
		}
		// Choose two staff with exactly the same move to demonstrate that stale plans fizzle safely.
		var a Action
		found := false
		for _, pr := range e.props {
			for i := 0; i < 16; i++ {
				if HotelAdjacent(pr.Cell, i) && e.occupied(i) < 0 {
					a = Action{Kind: "move", Choice: pr.ID, Number: i}
					found = true
					break
				}
			}
			if found {
				break
			}
		}
		if !found {
			t.Fatal("no move")
		}
		for i := 0; i < 2; i++ {
			if err = e.Act(e.players[i], a); err != nil {
				t.Fatal(err)
			}
		}
		e.Advance()
		e.Advance()
		slots := map[int]bool{}
		for _, p := range e.props {
			if slots[p.Cell] || p.Cell < 0 || p.Cell >= 16 {
				t.Fatalf("occupancy corrupted %+v", e.props)
			}
			slots[p.Cell] = true
		}
		if e.stage != "deduction" {
			t.Fatal("timeout failed to advance")
		}
		e.Advance()
		if e.Snapshot(e.prankster).Scores[e.prankster] != 0 {
			t.Fatal("prankster gained points without vote")
		}
		e.Advance()
	}
	if e.phase != "done" {
		t.Fatal("game did not finish")
	}
}
