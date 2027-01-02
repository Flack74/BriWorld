package party

import (
	"fmt"
	"math/rand"
	"reflect"
	"sort"
	"strings"
	"testing"
)

func TestTumblewoodGeneratedExpeditions(t *testing.T) {
	const seedCount = 1024
	terrains, puzzles, recipes, visitorWishes := map[string]bool{}, map[string]bool{}, map[string]bool{}, map[string]bool{}
	contracts := map[string]int{}
	for i := 0; i < seedCount; i++ {
		seed := int64(i*7919 - 123456)
		engine, err := NewTumblewood([]string{"Ranger"}, seed)
		if err != nil {
			t.Fatal(err)
		}
		e := engine.(*tumblewood)
		replay, _ := NewTumblewood([]string{"Ranger"}, seed)
		seenTerrain, seenRecipes, seenContracts := map[string]bool{}, map[string]bool{}, map[string]bool{}
		for round := 1; round <= tumblewoodRounds; round++ {
			snap := engine.Snapshot("Ranger")
			if !reflect.DeepEqual(snap, replay.Snapshot("Ranger")) {
				t.Fatalf("seed %d round %d not deterministic", seed, round)
			}
			if _, leaked := snap.Data["witness"]; leaked {
				t.Fatal("private construction witness exposed")
			}
			rocks := []int{}
			witness := append([]string(nil), e.witness...)
			for cell, tile := range e.board {
				if tile != "grass" && tile != "rock" && tile != "gate" {
					t.Fatalf("seed %d prefilled a buildable feature", seed)
				}
				if tile == "rock" {
					rocks = append(rocks, cell)
				}
				if tile != "grass" && witness[cell] != tile {
					t.Fatalf("seed %d witness displaced terrain", seed)
				}
			}
			if len(rocks) < 2 || len(rocks) > 4 {
				t.Fatalf("seed %d invalid boulder count %d", seed, len(rocks))
			}
			terrain := tumblewoodTerrainKey(rocks)
			if seenTerrain[terrain] {
				t.Fatalf("seed %d repeated terrain", seed)
			}
			seenTerrain[terrain], terrains[terrain] = true, true
			roundRecipes := []string{}
			for _, g := range e.guests {
				recipe := tumblewoodRecipe(g)
				if seenRecipes[recipe] || g.Features[0] == g.Features[1] || g.PairDistance < 1 || g.PairDistance > 2 {
					t.Fatalf("seed %d round %d duplicate/invalid recipe %s", seed, round, recipe)
				}
				seenRecipes[recipe], recipes[recipe], visitorWishes[g.ID+"/"+recipe] = true, true, true
				roundRecipes = append(roundRecipes, g.ID+"/"+recipe)
			}
			sort.Strings(roundRecipes)
			if e.contract == nil || seenContracts[e.contract.Kind] {
				t.Fatalf("seed %d round %d missing or repeated ranger contract", seed, round)
			}
			seenContracts[e.contract.Kind] = true
			contracts[e.contract.Kind]++
			puzzleID := fmt.Sprintf("%s|%s|%s/%d/%d/%s", terrain, strings.Join(roundRecipes, ","), e.contract.Kind, e.contract.Target, e.contract.Cell, e.contract.Feature)
			puzzles[puzzleID] = true
			for cell, tile := range witness {
				if tile == "grass" || tile == "rock" || tile == "gate" {
					continue
				}
				action := Action{Kind: "place", Number: cell, Choice: tile}
				if err := engine.Act("Ranger", action); err != nil {
					t.Fatalf("seed %d round %d invalid witness placement %d/%s: %v", seed, round, cell, tile, err)
				}
				if err := replay.Act("Ranger", action); err != nil {
					t.Fatal(err)
				}
			}
			r := e.evaluate()
			if r.Earned != 160 || r.GuestsHappy != 3 || r.Bonus != 10 || r.Contract == nil || !r.Contract.Satisfied {
				t.Fatalf("seed %d round %d unsolved generated witness: %+v", seed, round, r)
			}
			for _, instance := range []Engine{engine, replay} {
				if err := instance.Act("Ranger", Action{Kind: "open"}); err != nil {
					t.Fatal(err)
				}
				instance.Advance()
				instance.Advance()
			}
		}
		if engine.Snapshot("Ranger").Scores["Ranger"] != 480 {
			t.Fatalf("seed %d failed to complete a perfect expedition", seed)
		}
	}
	if len(terrains) < 700 || len(puzzles) < seedCount*3*95/100 || len(recipes) < 50 || len(visitorWishes) < 350 || len(contracts) != 5 {
		t.Fatalf("generation variety too narrow: terrains=%d puzzles=%d recipes=%d visitor wishes=%d contracts=%v", len(terrains), len(puzzles), len(recipes), len(visitorWishes), contracts)
	}
	t.Logf("Verified %d seeded expeditions / %d exact legal witness solves; %d unique obstacle layouts, %d unique puzzle signatures, %d recipes, %d character-specific wishes; contracts=%v", seedCount, seedCount*tumblewoodRounds, len(terrains), len(puzzles), len(recipes), len(visitorWishes), contracts)
}

func TestTumblewoodContractUsesOnlyReachableFeatures(t *testing.T) {
	board := make([]string, 25)
	for i := range board {
		board[i] = "grass"
	}
	board[22], board[17], board[16], board[18], board[0] = "gate", "path", "flowers", "pond", "flowers"
	paths, access := tumblewoodReach(board)
	if r := tumblewoodCheckContract(&tumblewoodContract{Kind: "duo", Feature: "flowers", Target: 2}, board, paths, access, 1); r.Satisfied || r.Progress != 1 {
		t.Fatalf("disconnected flower counted: %+v", r)
	}
	if r := tumblewoodCheckContract(&tumblewoodContract{Kind: "diversity", Target: 2}, board, paths, access, 1); !r.Satisfied || r.Progress != 2 {
		t.Fatalf("reachable diversity wrong: %+v", r)
	}
	if r := tumblewoodCheckContract(&tumblewoodContract{Kind: "landmark", Cell: 0, Target: 1}, board, paths, access, 1); r.Satisfied {
		t.Fatal("unconnected landmark incorrectly counted")
	}
	if r := tumblewoodCheckContract(&tumblewoodContract{Kind: "landmark", Cell: 17, Target: 1}, board, paths, access, 1); !r.Satisfied {
		t.Fatal("connected landmark ignored")
	}
}

func BenchmarkTumblewoodGeneration(b *testing.B) {
	for i := 0; i < b.N; i++ {
		e, err := NewTumblewood([]string{"solo"}, int64(i))
		if err != nil {
			b.Fatal(err)
		}
		e.Advance()
		e.Advance()
		e.Advance()
		e.Advance()
	}
}

// Simulate a mixed-ability team rather than using the perfect hidden witness.
// The trail builder chooses access, gardeners choose public wish feedback, and
// the improviser sometimes misplaces a piece or undoes their own work.
func TestTumblewoodTenMixedAbilityExpeditions(t *testing.T) {
	kinds := []string{"path", "tree", "flowers", "pond", "bench", "kiosk"}
	scores := map[int]int{}
	partial, happy, timeoutRounds, removals, mistakes := 0, 0, 0, 0, 0
	for match := 0; match < 10; match++ {
		players := []string{"Trail builder", "Gardener", "Improviser", "Ranger"}[:2+match%3]
		rng := rand.New(rand.NewSource(int64(811 + match*137)))
		engine, err := NewTumblewood(players, int64(8801+match*1213))
		if err != nil {
			t.Fatal(err)
		}
		e := engine.(*tumblewood)
		total := 0
		for season := 1; season <= 3; season++ {
			limit := 5 + (match*3+season*5)%12
			trailTurns := 2 + (match+season)%4
			for turn := 0; turn < limit; turn++ {
				player := players[turn%len(players)]
				if turn > 4 && (turn+season+match)%11 == 0 {
					for cell := 0; cell < len(e.board); cell++ {
						if e.owners[cell] == player {
							before := e.stock[e.board[cell]]
							piece := e.board[cell]
							if err := engine.Act(player, Action{Kind: "remove", Number: cell}); err != nil {
								t.Fatal(err)
							}
							if e.stock[piece] != before+1 {
								t.Fatal("undo did not restore stock")
							}
							removals++
							break
						}
					}
				}
				best := Action{}
				bestUtility := -100000
				for cell, tile := range e.board {
					if tile != "grass" {
						continue
					}
					for _, kind := range kinds {
						if e.stock[kind] == 0 || turn < trailTurns && kind != "path" || turn >= trailTurns && kind == "path" {
							continue
						}
						e.board[cell] = kind
						preview := e.evaluate()
						route, access := tumblewoodReach(e.board)
						e.board[cell] = "grass"
						utility := preview.Earned*10 + len(access)*2 + len(route)*3 + rng.Intn(10)
						if turn < trailTurns {
							utility = len(route)*50 + len(access)*12 + rng.Intn(15)
						}
						if player == "Improviser" && (turn+match+season)%4 == 0 {
							utility = rng.Intn(100)
							mistakes++
						}
						if utility > bestUtility {
							bestUtility = utility
							best = Action{Kind: "place", Choice: kind, Number: cell}
						}
					}
				}
				if best.Kind == "" || len(e.owners) >= tumblewoodBudget {
					break
				}
				if err := engine.Act(player, best); err != nil {
					t.Fatal(err)
				}
				if err := engine.Act(player, best); err == nil {
					t.Fatal("duplicate placement accepted")
				}
				if len(e.owners) > tumblewoodBudget {
					t.Fatal("budget exceeded")
				}
			}
			preview := e.evaluate()
			earned := 0
			for _, v := range preview.Visits {
				if v.Detail == "" {
					t.Fatal("missing visitor feedback")
				}
				earned += v.Points
				if v.Points == 15 || v.Points == 30 {
					partial++
				}
				if v.Satisfied {
					happy++
				}
			}
			if earned+preview.Bonus != preview.Earned {
				t.Fatal("incorrect score breakdown")
			}
			if preview.Earned < 0 || preview.Earned > 160 {
				t.Fatal("score outside range")
			}
			leaveOne := (match+season)%5 == 0
			for i, p := range players {
				if leaveOne && i == len(players)-1 {
					break
				}
				if err := engine.Act(p, Action{Kind: "open"}); err != nil {
					t.Fatal(err)
				}
				if err := engine.Act(p, Action{Kind: "place", Choice: "path", Number: 0}); err == nil {
					t.Fatal("locked ranger still edits")
				}
			}
			if leaveOne {
				timeoutRounds++
				if engine.Ready() {
					t.Fatal("premature all-ready")
				}
			} else if !engine.Ready() {
				t.Fatal("all-ready deadlock")
			}
			engine.Advance()
			total += preview.Earned
			for _, p := range players {
				snap := engine.Snapshot(p)
				if snap.Phase != "reveal" || snap.Scores[p] != total {
					t.Fatalf("score or reveal mismatch: %v", snap.Scores)
				}
			}
			engine.Advance()
		}
		if engine.Snapshot(players[0]).Phase != "done" {
			t.Fatal("expedition never completed")
		}
		scores[total]++
		t.Logf("match %02d, %d rangers: %d/480 points", match+1, len(players), total)
	}
	if len(scores) < 5 || partial < 10 || happy < 5 || timeoutRounds < 4 || removals < 1 || mistakes < 1 {
		t.Fatalf("insufficient mixed play: scores=%v partial=%d happy=%d timeouts=%d removals=%d", scores, partial, happy, timeoutRounds, removals)
	}
	t.Logf("30 rounds, %d distinct totals; %d partially fulfilled visitor wishes, %d delighted visitors, %d timeout reveals, %d owner undos", len(scores), partial, happy, timeoutRounds, removals)
}
