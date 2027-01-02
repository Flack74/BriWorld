package party

import (
	"encoding/json"
	"fmt"
	"math/rand"
	"reflect"
	"strings"
	"testing"
)

func coutureValid(t *testing.T, g *critterCouture) []string {
	t.Helper()
	// Build a legal full-tag look from the complete catalog, also proving brief solvability.
	for _, base := range []string{"fox"} {
		for _, h := range g.catalog {
			if h.Slot != "hat" {
				continue
			}
			for _, w := range g.catalog {
				if w.Slot != "wear" {
					continue
				}
				for _, p := range g.catalog {
					if p.Slot != "prop" {
						continue
					}
					for _, pose := range g.catalog {
						if pose.Slot != "pose" {
							continue
						}
						c := []string{base, h.ID, w.ID, p.ID, pose.ID}
						l, e := g.verifyLook(c)
						if e == nil && len(l.Tags) == 3 {
							return c
						}
					}
				}
			}
		}
	}
	t.Fatalf("unsolvable brief: %s", g.brief().Title)
	return nil
}
func TestCritterCouturePrivacyScoringAndLifecycle(t *testing.T) {
	e, err := NewCritterCouture([]string{"A", "B", "C"}, 2)
	if err != nil {
		t.Fatal(err)
	}
	g := e.(*critterCouture)
	for round := 1; round <= coutureRounds; round++ {
		valid := coutureValid(t, g)
		for _, p := range g.players {
			if err := g.Act(p, Action{Kind: "wardrobe_lock", Choices: valid}); err != nil {
				t.Fatal(err)
			}
		}
		if !g.Ready() {
			t.Fatal("dress not ready")
		}
		if err := g.Act("A", Action{Kind: "wardrobe_lock", Choices: valid}); err == nil {
			t.Fatal("duplicate look")
		}
		if _, ok := g.Snapshot("").Data["own_look"]; ok {
			t.Fatal("spectator sees look")
		}
		g.Advance()
		if g.stage != "vote" || g.phase != "playing" {
			t.Fatal("vote phase")
		}
		v := g.Snapshot("A")
		own := v.Data["own_id"].(string)
		if err := g.Act("A", Action{Kind: "runway_vote", Choice: own}); err == nil {
			t.Fatal("self vote accepted")
		}
		looks := v.Data["looks"].([]coutureLook)
		for _, l := range looks {
			if l.Author != "" || l.Objective != 0 || l.Votes != 0 || len(l.Tags) > 0 {
				t.Fatal("anonymous vote leaks result")
			}
		}
		for i, p := range g.players {
			other := g.players[(i+1)%3]
			if err := g.Act(p, Action{Kind: "runway_vote", Choice: g.looks[other].ID}); err != nil {
				t.Fatal(err)
			}
		}
		if !g.Ready() {
			t.Fatal("vote not ready")
		}
		g.Advance()
		if g.phase != "reveal" || len(g.results) != 3 {
			t.Fatal("reveal not complete")
		}
		for _, l := range g.results {
			if l.Objective != 60 || l.Votes != 1 || l.Points != 80 {
				t.Fatalf("invalid scoring: %+v", l)
			}
		}
		if g.scores["A"] != 80*round {
			t.Fatal("wrong cumulative score")
		}
		if err := g.Act("A", Action{Kind: "runway_vote", Choice: "look-1"}); err == nil {
			t.Fatal("late vote")
		}
		g.Advance()
	}
	if g.phase != "done" || g.scores["A"] != 240 {
		t.Fatal("incorrect final state")
	}
}
func TestCritterCoutureBudgetAndSolo(t *testing.T) {
	e, _ := NewCritterCouture([]string{"A"}, 0)
	g := e.(*critterCouture)
	for _, c := range [][]string{{"fox", "crown", "cape", "scepter", "twirl"}, {"fox", "fox", "plain", "empty", "wave"}, {"fox", "bogus", "plain", "empty", "wave"}} {
		if err := g.Act("A", Action{Kind: "wardrobe_lock", Choices: c}); err == nil {
			t.Fatalf("accepted %v", c)
		}
	}
	valid := coutureValid(t, g)
	if err := g.Act("spectator", Action{Kind: "wardrobe_lock", Choices: valid}); err == nil {
		t.Fatal("spectator played")
	}
	if err := g.Act("A", Action{Kind: "wardrobe_lock", Choices: valid}); err != nil {
		t.Fatal(err)
	}
	g.Advance()
	if g.stage != "results" || g.results[0].Stars != 3 || g.results[0].Points != 100 {
		t.Fatal("incorrect solo score")
	}
	g.Advance()
	g.Advance()
	if g.phase != "reveal" || len(g.results) != 0 {
		t.Fatal("timeout should not manufacture a look")
	}
}
func TestCritterCoutureAllBriefsAndSizedViews(t *testing.T) {
	players := []string{}
	for i := 0; i < 8; i++ {
		players = append(players, fmt.Sprint(i))
	}
	e, _ := NewCritterCouture(players, 10)
	g := e.(*critterCouture)
	for _, b := range coutureBriefs() {
		g.briefs[0] = b
		coutureValid(t, g)
	}
	for _, p := range players {
		_ = g.Act(p, Action{Kind: "wardrobe_lock", Choices: coutureValid(t, g)})
	}
	if !reflect.DeepEqual(g.Snapshot("").Scores, g.scores) {
		t.Fatal("score projection")
	}
	g.Advance()
	b, _ := json.Marshal(g.Snapshot("0"))
	if len(b) > 12000 {
		t.Fatal("oversized room view")
	}
	b, _ = json.Marshal(g.Snapshot(""))
	if strings.Contains(string(b), "own_id") || strings.Contains(string(b), "author") {
		t.Fatal("spectator vote leaks identity")
	}
	if _, err := NewCritterCouture(append(players, "9"), 0); err == nil {
		t.Fatal("accepted oversized roster")
	}
}

func TestCoutureExpandedDeckIsDistinctAndVaried(t *testing.T) {
	deck := coutureBriefs()
	if len(deck) < 48 {
		t.Fatalf("too small a brief deck: %d", len(deck))
	}
	seen := map[string]bool{}
	slots := map[string]bool{}
	tags := map[string]bool{}
	for _, item := range coutureCatalog() {
		if seen[item.ID] {
			t.Fatalf("duplicate item %s", item.ID)
		}
		seen[item.ID] = true
		slots[item.Slot] = true
		for _, tag := range item.Tags {
			tags[tag] = true
		}
	}
	if len(seen) < 49 || len(slots) != 5 {
		t.Fatal("wardrobe did not expand")
	}
	titles := map[string]bool{}
	for _, b := range deck {
		if titles[b.Title] || b.Prompt == "" {
			t.Fatalf("duplicate or empty brief %q", b.Title)
		}
		titles[b.Title] = true
		uniq := map[string]bool{}
		for _, tag := range b.Tags {
			if !tags[tag] || uniq[tag] {
				t.Fatalf("invalid tag in %s", b.Title)
			}
			uniq[tag] = true
		}
		if len(uniq) != 3 || !uniq[b.SignatureTag] || !slots[b.SignatureSlot] || b.SignatureSlot == "base" || b.Budget < 6 || b.Budget > 8 {
			t.Fatalf("invalid brief %+v", b)
		}
	}
	signatures := map[string]bool{}
	for seed := int64(0); seed < 200; seed++ {
		e, err := NewCritterCouture([]string{"A", "B"}, seed)
		if err != nil {
			t.Fatal(err)
		}
		g := e.(*critterCouture)
		again, _ := NewCritterCouture([]string{"A", "B"}, seed)
		if !reflect.DeepEqual(g.briefs, again.(*critterCouture).briefs) {
			t.Fatalf("non-deterministic seed %d", seed)
		}
		budgets := map[int]bool{}
		signatureSlots := map[string]bool{}
		roundTitles := map[string]bool{}
		signature := ""
		for _, b := range g.briefs {
			if budgets[b.Budget] || signatureSlots[b.SignatureSlot] || roundTitles[b.Title] {
				t.Fatalf("repeated challenge tier/slot/title in seed %d", seed)
			}
			budgets[b.Budget] = true
			signatureSlots[b.SignatureSlot] = true
			roundTitles[b.Title] = true
			signature += b.Title + "|"
		}
		if len(budgets) != 3 || !budgets[6] || !budgets[7] || !budgets[8] {
			t.Fatalf("missing budget tier in seed %d", seed)
		}
		signatures[signature] = true
	}
	if len(signatures) < 180 {
		t.Fatalf("poor room-to-room variation: %d unique decks", len(signatures))
	}
}

func TestCoutureEveryBriefHasMultipleFullScoreWardrobes(t *testing.T) {
	e, _ := NewCritterCouture([]string{"A"}, 13)
	g := e.(*critterCouture)
	items := map[string][]coutureItem{}
	for _, i := range g.catalog {
		items[i.Slot] = append(items[i.Slot], i)
	}
	successesByWardrobe := map[string]int{}
	// Every authored signature challenge must have several genuinely different
	// non-body styling combinations under its real budget, not one memorized solution.
	for _, b := range coutureBriefs() {
		g.briefs[0] = b
		solutions := map[string]bool{}
		hats := map[string]bool{}
		wears := map[string]bool{}
		props := map[string]bool{}
		for _, hat := range items["hat"] {
			for _, wear := range items["wear"] {
				for _, prop := range items["prop"] {
					for _, pose := range items["pose"] {
						if hat.Cost+wear.Cost+prop.Cost+pose.Cost > b.Budget {
							continue
						}
						choice := []string{"fox", hat.ID, wear.ID, prop.ID, pose.ID}
						look, err := g.verifyLook(choice)
						if err != nil || look.Objective != 60 {
							continue
						}
						wardrobe := strings.Join(choice[1:], "|")
						solutions[wardrobe] = true
						successesByWardrobe[wardrobe]++
						hats[hat.ID] = true
						wears[wear.ID] = true
						props[prop.ID] = true
					}
				}
			}
		}
		if len(solutions) < 8 || len(hats)+len(wears)+len(props) < 7 {
			t.Fatalf("brief %q too restrictive: %d full-score looks, diversity %d", b.Title, len(solutions), len(hats)+len(wears)+len(props))
		}
	}
	maxBriefs := 0
	for _, count := range successesByWardrobe {
		if count > maxBriefs {
			maxBriefs = count
		}
	}
	if maxBriefs >= len(coutureBriefs())/2 {
		t.Fatalf("one outfit dominates %d briefs", maxBriefs)
	}
	t.Logf("Best fixed wardrobe meets all tags in only %d/%d briefs; %d distinct wardrobes max at least one brief", maxBriefs, len(coutureBriefs()), len(successesByWardrobe))
}

func TestCoutureSignatureMustComeFromNamedSlot(t *testing.T) {
	e, _ := NewCritterCouture([]string{"A"}, 32)
	g := e.(*critterCouture)
	g.briefs[0] = coutureBrief{Title: "Signature test", Prompt: "...", Tags: []string{"royal", "sunny", "elegant"}, Budget: 6, SignatureTag: "royal", SignatureSlot: "hat"}
	// Royal tag in bow or cape must not score when the headwear is bare.
	look, err := g.verifyLook([]string{"fox", "bare", "cape", "bouquet", "bow"})
	if err != nil || look.Objective != 40 || len(look.Tags) != 2 {
		t.Fatalf("wrong-slot tag scored: %+v %v", look, err)
	}
	look, err = g.verifyLook([]string{"fox", "crown", "plain", "bouquet", "wave"})
	if err != nil || look.Objective != 60 || len(look.Tags) != 3 {
		t.Fatalf("matching headwear failed: %+v %v", look, err)
	}
	// Each budget is an authoritative constraint, not client-provided.
	if _, err = g.verifyLook([]string{"fox", "crown", "cape", "empty", "twirl"}); err == nil {
		t.Fatal("7-token look accepted under 6-token challenge")
	}
}

// Scripted stylists use different strategies and react to the current brief.
// This is an engine simulation, not a claim about human playtesting.
func TestCoutureRepeatPlaythroughs(t *testing.T) {
	rng := rand.New(rand.NewSource(174))
	deckSeen, looksSeen, winners := map[string]bool{}, map[string]bool{}, map[string]bool{}
	rounds, votes, failed, timeoutDress, timeoutVote, creativeUpsets := 0, 0, 0, 0, 0, 0
	for match := 0; match < 12; match++ {
		n := []int{1, 2, 3, 4, 6, 8}[match%6]
		players := make([]string, n)
		for i := range players {
			players[i] = fmt.Sprintf("stylist-%d", i)
		}
		e, err := NewCritterCouture(players, int64(101+match*19))
		if err != nil {
			t.Fatal(err)
		}
		g := e.(*critterCouture)
		expected := map[string]int{}
		for step := 0; step < coutureRounds; step++ {
			rounds++
			b := g.brief()
			deckSeen[b.Title] = true
			bySlot := map[string][]string{}
			for _, item := range g.catalog {
				bySlot[item.Slot] = append(bySlot[item.Slot], item.ID)
			}
			// Explore the real choice space; retain full and partial matches, allowing
			// stylists to optimize the brief or prioritize an unconventional appearance.
			choices := map[int][][]string{}
			for _, hat := range bySlot["hat"] {
				for _, wear := range bySlot["wear"] {
					for _, prop := range bySlot["prop"] {
						for _, pose := range bySlot["pose"] {
							c := []string{"fox", hat, wear, prop, pose}
							l, err := g.verifyLook(c)
							if err == nil {
								choices[l.Objective] = append(choices[l.Objective], c)
							}
						}
					}
				}
			}
			if len(choices[60]) < 8 || len(choices[40]) == 0 {
				t.Fatalf("uninteresting round: %+v", b)
			}
			for i, p := range players {
				if n > 2 && step == 1 && match%2 == 0 && i == n-1 {
					timeoutDress++
					continue
				}
				// Invalid wardrobe attempts must not lock the player out.
				if err := g.Act(p, Action{Kind: "wardrobe_lock", Choices: []string{"fox", "unknown", "cape", "wand", "point"}}); err == nil {
					t.Fatal("invalid look accepted")
				}
				failed++
				objective := 60
				if (i+step+match)%4 == 0 {
					objective = 40
				}
				if (i+2*step+match)%9 == 0 {
					objective = 20
				}
				if len(choices[objective]) == 0 {
					objective = 40
				}
				options := choices[objective]
				pick := append([]string(nil), options[rng.Intn(len(options))]...)
				pick[0] = bySlot["base"][rng.Intn(len(bySlot["base"]))]
				if err := g.Act(p, Action{Kind: "wardrobe_lock", Choices: pick}); err != nil {
					t.Fatal(err)
				}
				looksSeen[strings.Join(pick[1:], "|")] = true
				if g.looks[p].Objective != objective {
					t.Fatal("bad objective")
				}
			}
			g.Advance()
			if g.stage == "vote" {
				snap := g.Snapshot("")
				anonymous := snap.Data["looks"].([]coutureLook)
				if len(anonymous) != len(g.looks) {
					t.Fatal("lost entries")
				}
				for _, l := range anonymous {
					if l.Author != "" || l.Objective != 0 || l.Votes != 0 {
						t.Fatal("vote leak")
					}
				}
				for i, p := range players {
					if own, ok := g.looks[p]; ok {
						if err := g.Act(p, Action{Kind: "runway_vote", Choice: own.ID}); err == nil {
							t.Fatal("self vote accepted")
						}
						failed++
					}
					if n > 3 && step == 2 && i == 1 {
						timeoutVote++
						continue
					}
					// Aesthetic voting preference deliberately independent from the objective tags.
					// Different judges prefer hats, props or species and choose only among rivals.
					rivals := []coutureLook{}
					for _, l := range anonymous {
						if g.looks[p].ID != l.ID {
							rivals = append(rivals, l)
						}
					}
					if len(rivals) == 0 {
						continue
					}
					favorite := rivals[rng.Intn(len(rivals))]
					if n >= 3 && (match+step)%3 == 0 {
						// Deliberate shared taste for one look, even when it missed a brief tag.
						for _, l := range rivals {
							if g.byID[l.Items[1]].Color == "#d3a856" {
								favorite = l
								break
							}
						}
					}
					if err := g.Act(p, Action{Kind: "runway_vote", Choice: favorite.ID}); err != nil {
						t.Fatal(err)
					}
					votes++
				}
				g.Advance()
			}
			if g.phase != "reveal" || len(g.results) != len(g.looks) {
				t.Fatal("incomplete reveal")
			}
			totalVotes := 0
			for _, l := range g.results {
				if l.Points < 0 || l.Points > 100 || l.Cost > b.Budget || l.Objective != len(l.Tags)*20 {
					t.Fatalf("invalid reveal %+v", l)
				}
				calc := l.Objective
				if n == 1 {
					calc = calc * 100 / 60
					if l.Stars != len(l.Tags) {
						t.Fatal("wrong stars")
					}
				} else if g.judgesOnly {
					calc = calc * 100 / 60
					if l.Votes != 0 {
						t.Fatal("judges only should not have votes")
					}
				} else if n == 2 {
					calc += l.AccentBonus + l.EconomyBonus
					if l.Votes != 0 {
						t.Fatal("duel should not have votes")
					}
				} else {
					calc += 40 * l.Votes / (n - 1)
				}
				if l.Points != calc {
					t.Fatalf("wrong score %+v", l)
				}
				expected[l.Author] += l.Points
				totalVotes += l.Votes
			}
			if totalVotes != len(g.votes) {
				t.Fatal("vote mismatch")
			}
			if len(g.results) > 0 {
				first := g.results[0]
				for _, l := range g.results[1:] {
					if first.Points > l.Points && first.Objective < l.Objective {
						creativeUpsets++
						break
					}
				}
			}
			for _, p := range players {
				if expected[p] != g.scores[p] {
					t.Fatal("incorrect cumulative score")
				}
			}
			g.Advance()
		}
		if g.phase != "done" {
			t.Fatal("match didn't finish")
		}
		if n > 1 {
			best := -1
			winner := ""
			for _, p := range players {
				if g.scores[p] > best {
					best = g.scores[p]
					winner = p
				}
			}
			winners[winner] = true
		}
	}
	if len(deckSeen) < 20 || len(looksSeen) < 60 || len(winners) < 3 || votes < 75 || timeoutDress < 1 || timeoutVote < 1 || creativeUpsets < 1 {
		t.Fatalf("insufficient strategic variety: %d briefs, %d looks, %d winners, %d votes, %d dress timeouts, %d vote timeouts, %d audience upsets", len(deckSeen), len(looksSeen), len(winners), votes, timeoutDress, timeoutVote, creativeUpsets)
	}
	// No single memorized set of clothes can max out every signature brief.
	e, _ := NewCritterCouture([]string{"stylist"}, 0)
	g := e.(*critterCouture)
	first := coutureValid(t, g)
	matches := 0
	for _, b := range coutureBriefs() {
		g.briefs[0] = b
		if l, err := g.verifyLook(first); err == nil && l.Objective == 60 {
			matches++
		}
	}
	if matches >= len(coutureBriefs())/2 {
		t.Fatalf("one outfit scores too often (%d briefs)", matches)
	}
	t.Logf("12 matches / %d complete runways: %d distinct briefs, %d distinct outfits, %d winner identities, %d votes, %d blocked invalid actions, %d outfit timeouts, %d vote timeouts, %d audience upsets; memorized outfit maxed %d/%d briefs", rounds, len(deckSeen), len(looksSeen), len(winners), votes, failed, timeoutDress, timeoutVote, creativeUpsets, matches, len(coutureBriefs()))
}

// Verify every one of the 96 possible two-player brief/accent combinations, not
// merely the most convenient seed. Also ensure exact budget/signature integrity.
func TestCoutureDuelAccentCatalog(t *testing.T) {
	e, _ := NewCritterCouture([]string{"A", "B"}, 9)
	g := e.(*critterCouture)
	slots := map[string][]coutureItem{}
	for _, i := range g.catalog {
		slots[i.Slot] = append(slots[i.Slot], i)
	}
	minSolutions := 100000
	fixedHits := map[string]int{}
	for _, brief := range coutureBriefs() {
		accents, ok := coutureDuelAccents[brief.Title]
		if !ok || accents[0] == accents[1] {
			t.Fatalf("missing useful alternation for %s", brief.Title)
		}
		g.briefs[0] = brief
		for _, accent := range accents {
			if accent.Slot == brief.SignatureSlot || accent.Slot == "base" {
				t.Fatal("accent overlaps signature slot")
			}
			for _, tag := range brief.Tags {
				if accent.Tag == tag {
					t.Fatal("accent already counted in brief")
				}
			}
			g.accents[0] = accent
			solutions := 0
			for _, h := range slots["hat"] {
				for _, w := range slots["wear"] {
					for _, p := range slots["prop"] {
						for _, pose := range slots["pose"] {
							ids := []string{"fox", h.ID, w.ID, p.ID, pose.ID}
							l, err := g.verifyLook(ids)
							if err != nil {
								continue
							}
							matched := false
							for _, id := range ids {
								item := g.byID[id]
								if item.Slot == accent.Slot {
									for _, tag := range item.Tags {
										if tag == accent.Tag {
											matched = true
										}
									}
								}
							}
							if (l.AccentBonus == 20) != matched || (l.EconomyBonus == 20) != (len(l.Tags) >= 2 && l.Cost < brief.Budget) {
								t.Fatalf("incorrect duel bonus %+v", l)
							}
							if l.Objective+l.AccentBonus+l.EconomyBonus == 100 {
								solutions++
								fixedHits[strings.Join(ids[1:], "|")]++
							}
						}
					}
				}
			}
			if solutions < 8 {
				t.Fatalf("%q %v: only %d full-score styles", brief.Title, accent, solutions)
			}
			if solutions < minSolutions {
				minSolutions = solutions
			}
		}
	}
	maxFixed := 0
	for _, n := range fixedHits {
		if n > maxFixed {
			maxFixed = n
		}
	}
	t.Logf("96 duel challenges, each with at least %d perfect outfits; best fixed wardrobe solves %d/96 challenges", minSolutions, maxFixed)
	if maxFixed >= 32 {
		t.Fatal("duel wardrobe too dominant")
	}
}

func TestCoutureDuelNoMutualVoteAndTimeoutIntegrity(t *testing.T) {
	e, _ := NewCritterCouture([]string{"A", "B"}, 47)
	g := e.(*critterCouture)
	g.briefs[0] = coutureBrief{Title: "Beach day, Your Majesty", Prompt: "", Tags: []string{"royal", "sunny", "elegant"}, Budget: 6, SignatureTag: "royal", SignatureSlot: "hat"}
	g.accents[0] = coutureAccent{Slot: "pose", Tag: "playful"}
	// Crown and bouquet are 5 tokens; wave is free and grants the judge's accent.
	perfect := []string{"fox", "crown", "plain", "bouquet", "wave"}
	if err := g.Act("A", Action{Kind: "wardrobe_lock", Choices: perfect}); err != nil {
		t.Fatal(err)
	}
	own := g.Snapshot("A")
	if own.Data["duel"] != true || own.Data["duel_accent"] != g.accents[0] {
		t.Fatal("duel rules absent")
	}
	if _, ok := g.Snapshot("B").Data["own_look"]; ok {
		t.Fatal("rival can see locked outfit before reveal")
	}
	if _, ok := g.Snapshot("").Data["own_look"]; ok {
		t.Fatal("spectator can see outfit")
	}
	if g.Ready() {
		t.Fatal("should wait for both stylists")
	}
	// B disconnects/times out; no artificial audience bonus can be lost/gained.
	g.Advance()
	if g.stage != "results" || g.phase != "reveal" || len(g.results) != 1 || g.results[0].Points != 100 || g.scores["B"] != 0 {
		t.Fatalf("unexpected duel timeout result %+v", g.results)
	}
	if err := g.Act("B", Action{Kind: "runway_vote", Choice: "look-1"}); err == nil {
		t.Fatal("late duel vote accepted")
	}
	g.Advance()
	if g.stage != "dress" || g.round != 2 || g.Snapshot("A").Data["own_look"] != nil {
		t.Fatal("new brief did not clear previous locked look")
	}
	// Make two equally scoring outfits; both remain equal instead of random winner.
	c := coutureValid(t, g)
	for _, p := range g.players {
		if err := g.Act(p, Action{Kind: "wardrobe_lock", Choices: c}); err != nil {
			t.Fatal(err)
		}
	}
	g.Advance()
	if g.phase != "reveal" || len(g.results) != 2 || g.results[0].Points != g.results[1].Points {
		t.Fatal("duel tie not preserved")
	}
	g.Advance()
	g.Advance() // both time out
	if g.phase != "reveal" || len(g.results) != 0 {
		t.Fatal("empty duel fabricated a wardrobe")
	}
	g.Advance()
	if g.phase != "done" {
		t.Fatal("duel did not finish")
	}
}

func TestCoutureShortRunwayUsesJudgesAndDoesNotAwardForcedVotes(t *testing.T) {
	e, _ := NewCritterCouture([]string{"A", "B", "C"}, 8)
	g := e.(*critterCouture)
	valid := coutureValid(t, g)
	// First round: one entrant; second: two. No manufactured rival judgments.
	for round := 1; round <= 2; round++ {
		valid = coutureValid(t, g)
		for _, p := range g.players[:round] {
			if err := g.Act(p, Action{Kind: "wardrobe_lock", Choices: valid}); err != nil {
				t.Fatal(err)
			}
		}
		if g.Ready() {
			t.Fatal("cannot advance before timer while others may still submit")
		}
		g.Advance()
		if g.phase != "reveal" || !g.judgesOnly || len(g.results) != round {
			t.Fatal("forced vote for a short runway")
		}
		if g.Snapshot("A").Data["judges_only"] != true {
			t.Fatal("explanation absent")
		}
		for _, l := range g.results {
			if l.Points != 100 || l.Votes != 0 {
				t.Fatalf("wrong judge score %+v", l)
			}
		}
		g.Advance()
		if g.judgesOnly {
			t.Fatal("stale short-runway state")
		}
	}
	valid = coutureValid(t, g)
	for _, p := range g.players {
		if err := g.Act(p, Action{Kind: "wardrobe_lock", Choices: valid}); err != nil {
			t.Fatal(err)
		}
	}
	g.Advance()
	if g.stage != "vote" || g.judgesOnly {
		t.Fatal("full room failed to offer audience vote")
	}
}
func TestCoutureSnapshotsArePrivateIndependentAndReconnectable(t *testing.T) {
	e, _ := NewCritterCouture([]string{"A", "B", "C"}, 9)
	g := e.(*critterCouture)
	valid := coutureValid(t, g)
	if err := g.Act("A", Action{Kind: "wardrobe_lock", Choices: valid}); err != nil {
		t.Fatal(err)
	}
	snap := g.Snapshot("A")
	if !reflect.DeepEqual(snap, g.Snapshot("A")) {
		t.Fatal("reconnect not stable")
	}
	// Untrusted consumers may mutate their own projections, never engine state.
	look := snap.Data["own_look"].(coutureLook)
	look.Items[0] = "forged"
	look.Tags[0] = "forged"
	c := snap.Data["catalog"].([]coutureItem)
	c[3].ID = "forged"
	for i := range c {
		if len(c[i].Tags) > 0 {
			c[i].Tags[0] = "forged"
			break
		}
	}
	brief := snap.Data["brief"].(coutureBrief)
	brief.Tags[0] = "forged"
	snap.Scores["A"] = 999
	snap.Locked[0] = "B"
	current := g.Snapshot("A")
	if current.Data["own_look"].(coutureLook).Items[0] == "forged" || current.Data["brief"].(coutureBrief).Tags[0] == "forged" || current.Scores["A"] != 0 || current.Locked[0] != "A" {
		t.Fatal("snapshot aliases mutable state")
	}
	jsonB, _ := json.Marshal(g.Snapshot("B"))
	if strings.Contains(string(jsonB), "own_look") {
		t.Fatal("other player's locked look leaks")
	}
	for _, p := range []string{"B", "C"} {
		if err := g.Act(p, Action{Kind: "wardrobe_lock", Choices: valid}); err != nil {
			t.Fatal(err)
		}
	}
	g.Advance()
	vote := g.Snapshot("B")
	if err := g.Act("B", Action{Kind: "runway_vote", Choice: g.looks["A"].ID}); err != nil {
		t.Fatal(err)
	}
	bReconnect := g.Snapshot("B")
	if bReconnect.Data["own_vote"] != g.looks["A"].ID || bReconnect.Data["own_id"] != vote.Data["own_id"] {
		t.Fatal("vote lost across reconnect")
	}
	if _, ok := g.Snapshot("C").Data["own_vote"]; ok {
		t.Fatal("private vote leaked")
	}
	exposed := vote.Data["looks"].([]coutureLook)
	exposed[0].Items[0] = "forged"
	if g.Snapshot("B").Data["looks"].([]coutureLook)[0].Items[0] == "forged" {
		t.Fatal("vote view aliases engine items")
	}
	if err := g.Act("B", Action{Kind: "runway_vote", Choice: g.looks["C"].ID}); err == nil {
		t.Fatal("reconnect allowed duplicate vote")
	}
}
