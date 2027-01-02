package party

import (
	"fmt"
	"math/rand"
	"reflect"
	"sort"
	"strings"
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
			src := e.props[e.propIndex(r.Prop)].Cell
			first := r.Target
			if r.Via != nil {
				first = *r.Via
				if !HotelAdjacent(first, r.Target) || e.occupied(first) >= 0 || seen[first] {
					t.Fatal("invalid waypoint", r)
				}
				seen[first] = true
			}
			if !HotelAdjacent(src, first) || e.occupied(r.Target) >= 0 || seen[r.Target] {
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
				dest := r.Target
				if r.Via != nil {
					dest = *r.Via
				}
				a = Action{Kind: "move", Choice: r.Prop, Number: dest}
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
		for _, r := range e.requests {
			want := r.Target
			if r.Via != nil {
				want = *r.Via
			}
			if e.props[e.propIndex(r.Prop)].Cell != want {
				t.Fatal("first move failed")
			}
		}
		for i := 1; i < hotelTurns; i++ {
			for _, player := range e.players {
				a := Action{Kind: "wait"}
				if i == 1 {
					if r, ok := e.requests[player]; ok && r.Via != nil {
						a = Action{Kind: "move", Choice: r.Prop, Number: r.Target}
					}
				}
				if i == 2 && player == witness {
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

// Across every supported room size, two simultaneous delivery turns must
// solve the generated puzzle without collision. A third turn gathers clues.
func TestGhostlightHotelRoutesAndCorpus(t *testing.T) {
	signatures := map[string]bool{}
	variants := map[string]bool{}
	themes := map[string]bool{}
	twoSteps := 0
	for n := 4; n <= 8; n++ {
		for seed := int64(0); seed < 120; seed++ {
			a, _ := NewGhostlightHotel(museumPlayers(n), seed)
			b, _ := NewGhostlightHotel(museumPlayers(n), seed)
			e := a.(*ghostlightHotel)
			seenThemes := map[string]bool{}
			seenVariants := map[string]bool{}
			for night := 1; night <= hotelRounds; night++ {
				if !reflect.DeepEqual(a.Snapshot(""), b.Snapshot("")) {
					t.Fatal("same-seed public mismatch", seed)
				}
				if seenThemes[e.theme.Title] {
					t.Fatal("repeated theme")
				}
				seenThemes[e.theme.Title] = true
				themes[e.theme.Title] = true
				key := e.theme.Title
				cells := map[int]bool{}
				for _, p := range e.props {
					if cells[p.Cell] || seenVariants[p.Name] {
						t.Fatal("repeated prop/position")
					}
					cells[p.Cell] = true
					seenVariants[p.Name] = true
					variants[p.Name] = true
					key += fmt.Sprintf("/%s:%d", p.Name, p.Cell)
				}
				signatures[key] = true
				for i := 1; i < len(e.props); i++ {
					if e.props[i-1].ID >= e.props[i].ID {
						t.Fatal("public prop order")
					}
				}
				clears := map[string]bool{}
				reserved := map[int]bool{}
				for p, r := range e.requests {
					if e.alibis[p] == p || e.alibis[p] == e.prankster || clears[e.alibis[p]] {
						t.Fatal("bad alibi assignment")
					}
					clears[e.alibis[p]] = true
					src := e.props[e.propIndex(r.Prop)].Cell
					first := r.Target
					if reserved[r.Target] || cells[r.Target] {
						t.Fatal("blocked final room")
					}
					reserved[r.Target] = true
					if r.Via != nil {
						twoSteps++
						first = *r.Via
						if reserved[first] || cells[first] || !HotelAdjacent(first, r.Target) {
							t.Fatal("bad waypoint")
						}
						reserved[first] = true
					}
					if !HotelAdjacent(src, first) {
						t.Fatal("unreachable first move")
					}
				}
				if len(clears) != n-1 || e.alibis[e.prankster] == e.prankster {
					t.Fatal("ambiguous culprit")
				}
				for turn := 1; turn <= 2; turn++ {
					for _, p := range e.players {
						r, ok := e.requests[p]
						action := Action{Kind: "wait"}
						if ok && e.props[e.propIndex(r.Prop)].Cell != r.Target {
							dest := r.Target
							if turn == 1 && r.Via != nil {
								dest = *r.Via
							}
							action = Action{Kind: "move", Choice: r.Prop, Number: dest}
						}
						if err := e.Act(p, action); err != nil {
							t.Fatal("route rejected", err)
						}
					}
					e.Advance()
				}
				if e.fulfilledRequests() != n-1 {
					t.Fatal("unsolvable parallel route")
				}
				e.Advance()
				e.Advance()
				e.Advance()
				// Advance comparison engine through same number of service/audit phases;
				// opening state for the next night is unaffected by previous choices.
				for j := 0; j < 5; j++ {
					b.Advance()
				}
				// Score views differ only after actions; all public generated content must match.
				if night < hotelRounds {
					for p := range e.scores {
						e.scores[p] = 0
					}
				}
			}
		}
	}
	if len(variants) != 48 || len(themes) != 12 || len(signatures) < 1700 || twoSteps < 1000 {
		t.Fatalf("poor variation: %d variants, %d themes, %d lineups, %d two-hop routes", len(variants), len(themes), len(signatures), twoSteps)
	}
	t.Logf("%d prop variants, %d themes, %d distinct night layouts, %d verified two-step deliveries", len(variants), len(themes), len(signatures), twoSteps)
}

// Ten complete matches. Simulated guests route their own private ticket,
// sometimes choose a bad move, inspect and vote; pranksters try a legal public
// board disruption. No direct state writes or manual reveal manipulation.
func TestGhostlightHotelTenSimulatedMatches(t *testing.T) {
	rng := rand.New(rand.NewSource(20270103))
	caught, escaped, pranks, moves, inspections, votes, delivered, possible := 0, 0, 0, 0, 0, 0, 0, 0
	outcomes := map[int]bool{}
	for match := 0; match < 10; match++ {
		eng, _ := NewGhostlightHotel(museumPlayers(4+match%5), int64(301+match))
		e := eng.(*ghostlightHotel)
		for night := 1; night <= hotelRounds; night++ {
			for turn := 1; turn <= hotelTurns; turn++ {
				for _, p := range e.players {
					if e.privateNotes[p] != "" && !e.shared[p] && rng.Intn(3) != 0 {
						if err := e.Act(p, Action{Kind: "share_note"}); err != nil {
							t.Fatal(err)
						}
					}
					a := Action{Kind: "wait"}
					if p == e.prankster {
						if !e.pranked && turn == (match%3)+1 {
							// The prankster sees only public props, so pick any legal
							// adjacent move/swap; sometimes it hits an important delivery.
							options := []Action{}
							for _, pr := range e.props {
								for dst := 0; dst < 16; dst++ {
									if HotelAdjacent(pr.Cell, dst) {
										options = append(options, Action{Kind: "prank", Choice: pr.ID, Number: dst})
									}
								}
							}
							if len(options) > 0 {
								a = options[rng.Intn(len(options))]
							}
						}
					} else {
						r := e.requests[p]
						src := e.props[e.propIndex(r.Prop)].Cell
						if src == r.Target || turn == 3 && match%3 != 0 {
							if e.privateNotes[p] == "" {
								a = Action{Kind: "inspect", Number: rng.Intn(16)}
							}
						} else {
							// Navigate along a free path; the ideal authored route is one
							// option, but after a collision/prank a different turn can recover.
							candidates := []int{}
							best := 99
							for dst := 0; dst < 16; dst++ {
								if !HotelAdjacent(src, dst) || e.occupied(dst) >= 0 {
									continue
								}
								distance := absHotel(dst/4-r.Target/4) + absHotel(dst%4-r.Target%4)
								if distance < best {
									best = distance
									candidates = []int{dst}
								} else if distance == best {
									candidates = append(candidates, dst)
								}
							}
							if len(candidates) > 0 {
								dst := candidates[rng.Intn(len(candidates))]
								if match%3 == 0 && r.Via != nil && HotelAdjacent(src, *r.Via) && e.occupied(*r.Via) < 0 && !HotelAdjacent(src, r.Target) {
									dst = *r.Via
								}
								if match%3 == 2 && rng.Intn(3) == 0 {
									all := []int{}
									for i := 0; i < 16; i++ {
										if HotelAdjacent(src, i) && e.occupied(i) < 0 {
											all = append(all, i)
										}
									}
									dst = all[rng.Intn(len(all))]
								}
								a = Action{Kind: "move", Choice: r.Prop, Number: dst}
							} else if e.privateNotes[p] == "" {
								a = Action{Kind: "inspect", Number: rng.Intn(16)}
							}
						}
					}
					if err := e.Act(p, a); err != nil {
						t.Fatalf("legal simulated hotel action rejected %+v: %v", a, err)
					}
					if a.Kind == "move" {
						moves++
					}
					if a.Kind == "inspect" {
						inspections++
					}
				}
				if !e.Ready() {
					t.Fatal("service plans missing")
				}
				e.Advance()
			}
			if e.pranked {
				pranks++
			}
			// Staff may share their report before casting the final ballot.
			for _, p := range e.players {
				if e.privateNotes[p] != "" && !e.shared[p] && match%3 != 2 {
					if err := e.Act(p, Action{Kind: "share_note"}); err != nil {
						t.Fatal(err)
					}
				}
			}
			for _, p := range e.players {
				clears := map[string]bool{}
				for _, author := range e.players {
					if e.shared[author] || (author == p && e.privateNotes[p] != "") {
						clears[e.alibis[author]] = true
					}
				}
				options := []string{}
				for _, name := range e.players {
					if name != p && !clears[name] {
						options = append(options, name)
					}
				}
				if len(options) == 0 || match%3 == 2 {
					options = nil
					for _, name := range e.players {
						if name != p {
							options = append(options, name)
						}
					}
				}
				if err := e.Act(p, Action{Kind: "vote", Choice: options[rng.Intn(len(options))]}); err != nil {
					t.Fatal(err)
				}
				votes++
			}
			if !e.Ready() {
				t.Fatal("votes missing")
			}
			e.Advance()
			if e.caught {
				caught++
			} else {
				escaped++
			}
			delivered += e.fulfilled
			possible += len(e.requests)
			outcomes[e.fulfilled] = true
			for p, score := range e.scores {
				if score < 0 || score > night*170 {
					t.Fatal("score bound", p, score)
				}
			}
			e.Advance()
		}
		if e.phase != "done" {
			t.Fatal("incomplete match")
		}
	}
	if caught == 0 || escaped == 0 || pranks == 0 || delivered == possible || delivered == 0 || len(outcomes) < 3 {
		t.Fatalf("outcome variety missing %d %d %d %d/%d", caught, escaped, pranks, delivered, possible)
	}
	t.Logf("10 complete matches: 30 nights, %d moves, %d inspections, %d actual ballots, %d successful pranks, %d/%d deliveries, %d caught / %d escapes", moves, inspections, votes, pranks, delivered, possible, caught, escaped)
}
func absHotel(x int) int {
	if x < 0 {
		return -x
	}
	return x
}

func TestGhostlightHotelSecureDeliveryAndPrankPriority(t *testing.T) {
	eng, _ := NewGhostlightHotel(museumPlayers(4), 77)
	e := eng.(*ghostlightHotel)
	owner := ""
	var request hotelRequest
	for _, p := range e.players {
		if r, ok := e.requests[p]; ok && r.Via == nil {
			owner = p
			request = r
			break
		}
	}
	if owner == "" {
		t.Fatal("missing one-hop request")
	}
	before := e.Snapshot(owner)
	if e.Act(owner, Action{Kind: "guard", Choice: request.Prop}) == nil || e.Act(e.prankster, Action{Kind: "guard", Choice: request.Prop}) == nil {
		t.Fatal("invalid guard accepted")
	}
	if !reflect.DeepEqual(before, e.Snapshot(owner)) {
		t.Fatal("invalid guard mutated state")
	}
	if err := e.Act(owner, Action{Kind: "move", Choice: request.Prop, Number: request.Target}); err != nil {
		t.Fatal(err)
	}
	e.Advance()
	if e.props[e.propIndex(request.Prop)].Cell != request.Target {
		t.Fatal("delivery did not arrive")
	}
	// Secure own completed delivery; opponent cannot deliberately dislodge it.
	if err := e.Act(owner, Action{Kind: "guard", Choice: request.Prop}); err != nil {
		t.Fatal(err)
	}
	to := -1
	for i := 0; i < 16; i++ {
		if HotelAdjacent(request.Target, i) {
			to = i
			break
		}
	}
	if err := e.Act(e.prankster, Action{Kind: "prank", Choice: request.Prop, Number: to}); err != nil {
		t.Fatal(err)
	}
	helper := ""
	for _, p := range e.players {
		if p != owner && p != e.prankster {
			helper = p
			break
		}
	}
	if e.Act(helper, Action{Kind: "guard", Choice: request.Prop}) == nil {
		t.Fatal("forged guard of another player's prop")
	}
	e.Advance()
	if e.pranked || e.props[e.propIndex(request.Prop)].Cell != request.Target {
		t.Fatal("guard did not block prank or consumed prank")
	}
	if !strings.Contains(e.Snapshot(e.prankster).Data["plan_feedback"].(string), "stopped") || !strings.Contains(e.Snapshot(owner).Data["plan_feedback"].(string), "secured") {
		t.Fatal("private outcome missing")
	}
	if _, ok := e.Snapshot("").Data["plan_feedback"]; ok {
		t.Fatal("spectator feedback leak")
	}
	if e.Snapshot(helper).Data["plan_feedback"] == e.Snapshot(e.prankster).Data["plan_feedback"] {
		t.Fatal("opponent outcome leak")
	}
	// Without another guard, the planned prank gets priority over a conflicting staff move.
	if err := e.Act(e.prankster, Action{Kind: "prank", Choice: request.Prop, Number: to}); err != nil {
		t.Fatal(err)
	}
	for _, p := range []string{owner, helper} {
		for i := 0; i < 16; i++ {
			if HotelAdjacent(request.Target, i) && e.occupied(i) < 0 {
				if err := e.Act(p, Action{Kind: "move", Choice: request.Prop, Number: i}); err != nil {
					t.Fatal(err)
				}
				break
			}
		}
	}
	e.Advance()
	if !e.pranked || e.props[e.propIndex(request.Prop)].Cell != to || e.stage != "deduction" {
		t.Fatal("prank priority or safe occupancy failed")
	}
	slots := map[int]bool{}
	for _, p := range e.props {
		if slots[p.Cell] {
			t.Fatal("overlap")
		}
		slots[p.Cell] = true
	}
}

func TestGhostlightHotelWaitOnlyCannotFarmDelivery(t *testing.T) {
	eng, _ := NewGhostlightHotel(museumPlayers(4), 117)
	e := eng.(*ghostlightHotel)
	waiter := ""
	var request hotelRequest
	for _, p := range e.players {
		if r, ok := e.requests[p]; ok && r.Via == nil {
			waiter = p
			request = r
			break
		}
	}
	helper := ""
	for _, p := range e.players {
		if p != waiter && p != e.prankster {
			helper = p
			break
		}
	}
	if err := e.Act(waiter, Action{Kind: "wait"}); err != nil {
		t.Fatal(err)
	}
	if err := e.Act(helper, Action{Kind: "move", Choice: request.Prop, Number: request.Target}); err != nil {
		t.Fatal(err)
	}
	e.Advance()
	for turn := 2; turn <= 3; turn++ {
		if err := e.Act(waiter, Action{Kind: "wait"}); err != nil {
			t.Fatal(err)
		}
		e.Advance()
	}
	e.Advance()
	if e.scores[waiter] != 0 || e.acted[waiter] || e.props[e.propIndex(request.Prop)].Cell != request.Target {
		t.Fatal("idle waiter farmed points")
	}
}

func TestGhostlightHotelSnapshotIsolation(t *testing.T) {
	eng, _ := NewGhostlightHotel(museumPlayers(4), 22)
	e := eng.(*ghostlightHotel)
	for _, p := range e.players {
		r, ok := e.requests[p]
		if !ok || r.Via == nil {
			continue
		}
		copyReq := e.Snapshot(p).Data["request"].(hotelRequest)
		initial := *r.Via
		*copyReq.Via = 99
		if *e.requests[p].Via != initial {
			t.Fatal("snapshot aliases private request")
		}
		e.Advance()
		e.Advance()
		e.Advance()
		e.Advance()
		pub := e.Snapshot("").Data["results"].([]hotelResult)
		for _, result := range pub {
			if result.Player == p && result.Request != nil && result.Request.Via != nil {
				*result.Request.Via = 99
			}
		}
		if *e.requests[p].Via != initial {
			t.Fatal("reveal result aliases private request")
		}
		return
	}
	t.Fatal("no two-step request")
}
