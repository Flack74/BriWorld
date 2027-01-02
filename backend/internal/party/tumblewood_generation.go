package party

import (
	"fmt"
	"math/rand"
	"sort"
	"strconv"
	"strings"
)

// Every generated puzzle has a private construction witness. The public board
// contains only natural terrain; neither the witness nor the solution is sent
// over the socket. Generating a playable island never requires an expensive
// search against a production room.
type tumblewoodContract struct {
	Kind        string `json:"kind"`
	Title       string `json:"title"`
	Description string `json:"description"`
	Target      int    `json:"target"`
	Cell        int    `json:"cell"`
	Feature     string `json:"feature,omitempty"`
}

type tumblewoodContractResult struct {
	Satisfied bool   `json:"satisfied"`
	Progress  int    `json:"progress"`
	Target    int    `json:"target"`
	Detail    string `json:"detail"`
}

type tumblewoodPuzzle struct {
	Layout   string
	Rocks    []int
	Guests   []tumblewoodGuest
	Contract tumblewoodContract
	Witness  []string
}

var tumblewoodFeatureKinds = []string{"tree", "flowers", "pond", "bench", "kiosk"}
var tumblewoodContractKinds = []string{"compact", "landmark", "diversity", "duo", "budget"}
var tumblewoodLayoutAdjectives = []string{"Alder", "Birch", "Bramble", "Clover", "Fern", "Hazel", "Juniper", "Maple", "Mossy", "Pine", "Rowan", "Willow"}
var tumblewoodLayoutNouns = []string{"Hollow", "Crossing", "Ridge"}

func tumblewoodRecipe(g tumblewoodGuest) string {
	features := []string{g.Features[0], g.Features[1]}
	sort.Strings(features)
	distance := g.PairDistance
	if distance < 1 {
		distance = 2
	}
	return strings.Join(features, "+") + "/" + g.Zone + "/" + strconv.Itoa(distance)
}

func tumblewoodTerrainKey(rocks []int) string {
	ordered := append([]int(nil), rocks...)
	sort.Ints(ordered)
	parts := make([]string, len(ordered))
	for i, r := range ordered {
		parts[i] = strconv.Itoa(r)
	}
	return strings.Join(parts, ",")
}

func tumblewoodFeatureTitle(id string) string {
	switch id {
	case "tree":
		return "Tree"
	case "flowers":
		return "Flowers"
	case "pond":
		return "Pond"
	case "bench":
		return "Bench"
	case "kiosk":
		return "Kiosk"
	}
	return id
}

func tumblewoodWishTitle(a, b string) string {
	key := []string{a, b}
	sort.Strings(key)
	switch strings.Join(key, "+") {
	case "bench+flowers":
		return "A garden picnic"
	case "bench+kiosk":
		return "A café seat"
	case "bench+pond":
		return "A waterside rest"
	case "bench+tree":
		return "A shady reading nook"
	case "flowers+kiosk":
		return "A floral café"
	case "flowers+pond":
		return "Wildflowers by the water"
	case "flowers+tree":
		return "A woodland garden"
	case "kiosk+pond":
		return "A waterside snack"
	case "kiosk+tree":
		return "A woodland snack"
	case "pond+tree":
		return "A little nature walk"
	}
	return "A special woodland visit"
}

func tumblewoodZoneAllows(zone string, cell int) bool {
	d := tumblewoodDistance(cell, tumblewoodGate)
	return zone == "quiet" && d >= 3 || zone == "near" && d <= 2 || zone != "quiet" && zone != "near"
}

// Grow a connected, seed-varied path spine. The sorted frontier means RNG is
// the only source of variety, not nondeterministic map iteration.
func tumblewoodGrowRoute(rng *rand.Rand, count int) map[int]bool {
	route := map[int]bool{tumblewoodGate: true}
	for len(route) < count+1 {
		frontierSet := map[int]bool{}
		for cell := range route {
			for _, n := range tumblewoodNeighbours(cell) {
				if !route[n] {
					frontierSet[n] = true
				}
			}
		}
		frontier := make([]int, 0, len(frontierSet))
		for i := 0; i < tumblewoodSize*tumblewoodSize; i++ {
			if frontierSet[i] {
				frontier = append(frontier, i)
			}
		}
		route[frontier[rng.Intn(len(frontier))]] = true
	}
	return route
}

func tumblewoodHabitatSites(route map[int]bool) []int {
	sites := map[int]bool{}
	for cell := range route {
		for _, n := range tumblewoodNeighbours(cell) {
			if !route[n] {
				sites[n] = true
			}
		}
	}
	ordered := make([]int, 0, len(sites))
	for i := 0; i < tumblewoodSize*tumblewoodSize; i++ {
		if sites[i] {
			ordered = append(ordered, i)
		}
	}
	return ordered
}

func tumblewoodFeatureCount(assigned map[int]string) map[string]int {
	counts := map[string]int{}
	for _, tile := range assigned {
		counts[tile]++
	}
	return counts
}

func tumblewoodCanAssign(assigned map[int]string, counts map[string]int, cell int, kind string) bool {
	if old, ok := assigned[cell]; ok {
		return old == kind
	}
	return counts[kind] < tumblewoodInitialStock[kind]
}

// Each guest receives a new pair, zone, and spacing contract. Try actual
// reachable cells rather than independently rolling impossible combinations.
func tumblewoodAssignGuests(rng *rand.Rand, identities []tumblewoodGuest, sites []int, previous map[string]bool) ([]tumblewoodGuest, map[int]string, bool) {
	guests := make([]tumblewoodGuest, 0, len(identities))
	assigned := map[int]string{}
	used := map[string]bool{}
	zones := []string{"quiet", "near", "any"}
	rng.Shuffle(len(zones), func(i, j int) { zones[i], zones[j] = zones[j], zones[i] })
	for i, identity := range identities {
		zone := zones[i]
		preferred := 1 + rng.Intn(2)
		counts := tumblewoodFeatureCount(assigned)
		found := false
		for _, distance := range []int{preferred, 3 - preferred} {
			pairs := [][2]int{}
			for aIndex, a := range sites {
				if !tumblewoodZoneAllows(zone, a) {
					continue
				}
				for _, b := range sites[aIndex+1:] {
					if tumblewoodZoneAllows(zone, b) && tumblewoodDistance(a, b) <= distance {
						pairs = append(pairs, [2]int{a, b})
					}
				}
			}
			rng.Shuffle(len(pairs), func(i, j int) { pairs[i], pairs[j] = pairs[j], pairs[i] })
			kinds := rng.Perm(len(tumblewoodFeatureKinds))
			for _, pair := range pairs {
				for _, ai := range kinds {
					a := tumblewoodFeatureKinds[ai]
					if !tumblewoodCanAssign(assigned, counts, pair[0], a) {
						continue
					}
					for _, bi := range kinds {
						b := tumblewoodFeatureKinds[bi]
						if a == b || !tumblewoodCanAssign(assigned, counts, pair[1], b) {
							continue
						}
						g := identity
						g.Features = [2]string{a, b}
						g.Zone = zone
						g.PairDistance = distance
						g.Wish = tumblewoodWishTitle(a, b)
						key := tumblewoodRecipe(g)
						if previous[key] || used[key] {
							continue
						}
						assigned[pair[0]], assigned[pair[1]] = a, b
						guests = append(guests, g)
						used[key] = true
						found = true
						break
					}
					if found {
						break
					}
				}
				if found {
					break
				}
			}
			if found {
				break
			}
		}
		if !found {
			return nil, nil, false
		}
	}
	return guests, assigned, true
}

func tumblewoodAddFeature(rng *rand.Rand, sites []int, assigned map[int]string, feature string) bool {
	if tumblewoodFeatureCount(assigned)[feature] >= tumblewoodInitialStock[feature] {
		return false
	}
	free := []int{}
	for _, cell := range sites {
		if _, ok := assigned[cell]; !ok {
			free = append(free, cell)
		}
	}
	if len(free) == 0 {
		return false
	}
	assigned[free[rng.Intn(len(free))]] = feature
	return true
}

// A ranger contract is optional to visitors and changes the bonus challenge.
// Every contract is constructed from (or adds one habitat to) the witness.
func tumblewoodMakeContract(rng *rand.Rand, kind string, route map[int]bool, sites []int, assigned map[int]string) (tumblewoodContract, bool) {
	pathCount := len(route) - 1
	switch kind {
	case "compact":
		target := pathCount
		if target < 4 {
			target = 4
		}
		return tumblewoodContract{"compact", "Small footprint", fmt.Sprintf("Delight every visitor using at most %d path tiles.", target), target, 0, ""}, true
	case "landmark":
		landmarks := []int{}
		for i := 0; i < tumblewoodSize*tumblewoodSize; i++ {
			if route[i] && tumblewoodDistance(i, tumblewoodGate) >= 2 {
				landmarks = append(landmarks, i)
			}
		}
		if len(landmarks) == 0 {
			return tumblewoodContract{}, false
		}
		cell := landmarks[rng.Intn(len(landmarks))]
		return tumblewoodContract{"landmark", "Trail marker", fmt.Sprintf("Connect the marked meadow (row %d, tile %d) to the gate with a path.", cell/tumblewoodSize+1, cell%tumblewoodSize+1), 1, cell, ""}, true
	case "diversity":
		counts := tumblewoodFeatureCount(assigned)
		target := 4
		for _, index := range rng.Perm(len(tumblewoodFeatureKinds)) {
			if len(counts) >= target {
				break
			}
			kind := tumblewoodFeatureKinds[index]
			if counts[kind] == 0 && pathCount+len(assigned) < tumblewoodBudget && tumblewoodAddFeature(rng, sites, assigned, kind) {
				counts[kind] = 1
			}
		}
		if len(counts) < target {
			return tumblewoodContract{}, false
		}
		return tumblewoodContract{"diversity", "Little biodiversity", "Create four different kinds of reachable park features.", target, 0, ""}, true
	case "duo":
		counts := tumblewoodFeatureCount(assigned)
		for _, index := range rng.Perm(len(tumblewoodFeatureKinds)) {
			f := tumblewoodFeatureKinds[index]
			if counts[f] >= 2 || counts[f] == 1 && pathCount+len(assigned) < tumblewoodBudget && tumblewoodAddFeature(rng, sites, assigned, f) {
				return tumblewoodContract{"duo", "Double delight", fmt.Sprintf("Create two reachable %s features.", strings.ToLower(tumblewoodFeatureTitle(f))), 2, 0, f}, true
			}
		}
		return tumblewoodContract{}, false
	case "budget":
		target := pathCount + len(assigned)
		if target < tumblewoodBudget {
			target++
		}
		return tumblewoodContract{"budget", "Mindful planning", fmt.Sprintf("Finish with no more than %d built pieces (paths and features together).", target), target, 0, ""}, true
	}
	return tumblewoodContract{}, false
}

func tumblewoodWitness(route map[int]bool, assigned map[int]string, rocks []int) []string {
	board := make([]string, tumblewoodSize*tumblewoodSize)
	for i := range board {
		board[i] = "grass"
	}
	for cell := range route {
		board[cell] = "path"
	}
	board[tumblewoodGate] = "gate"
	for cell, feature := range assigned {
		board[cell] = feature
	}
	for _, r := range rocks {
		board[r] = "rock"
	}
	return board
}

func tumblewoodFreeRocks(route map[int]bool, assigned map[int]string) []int {
	free := []int{}
	for i := 0; i < tumblewoodSize*tumblewoodSize; i++ {
		if route[i] {
			continue
		}
		if _, used := assigned[i]; !used {
			free = append(free, i)
		}
	}
	return free
}

// The deterministic fallback uses three disjoint wish pairs adjacent to one
// connected spine. It can choose both spacing rules; only six recipes can
// have been used before round three, far fewer than the options on this spine.
func tumblewoodFallbackGuests(identities []tumblewoodGuest, previous map[string]bool) ([]tumblewoodGuest, map[int]string) {
	pairs := [][2]int{{11, 6}, {16, 21}, {13, 8}}
	zones := []string{"quiet", "near", "any"}
	assigned := map[int]string{}
	selected := make([]tumblewoodGuest, len(identities))
	var visit func(int) bool
	visit = func(i int) bool {
		if i == len(identities) {
			return true
		}
		counts := tumblewoodFeatureCount(assigned)
		for distance := 1; distance <= 2; distance++ {
			for _, a := range tumblewoodFeatureKinds {
				for _, b := range tumblewoodFeatureKinds {
					if a == b || counts[a] >= tumblewoodInitialStock[a] || counts[b] >= tumblewoodInitialStock[b] {
						continue
					}
					g := identities[i]
					g.Features, g.Zone, g.PairDistance, g.Wish = [2]string{a, b}, zones[i], distance, tumblewoodWishTitle(a, b)
					if previous[tumblewoodRecipe(g)] {
						continue
					}
					pair := pairs[i]
					assigned[pair[0]], assigned[pair[1]], selected[i] = a, b, g
					if visit(i + 1) {
						return true
					}
					delete(assigned, pair[0])
					delete(assigned, pair[1])
				}
			}
		}
		return false
	}
	if visit(0) {
		return selected, assigned
	}
	// A conservative final fallback (unreachable with an expedition's ≤6
	// used recipes) keeps the game playable even for a corrupted caller.
	for i, pair := range pairs {
		g := identities[i]
		a, b := tumblewoodFeatureKinds[i], tumblewoodFeatureKinds[i+1]
		g.Features, g.Zone, g.PairDistance, g.Wish = [2]string{a, b}, zones[i], 2, tumblewoodWishTitle(a, b)
		selected[i] = g
		assigned[pair[0]], assigned[pair[1]] = a, b
	}
	return selected, assigned
}

func tumblewoodGeneratePuzzle(rng *rand.Rand, identities []tumblewoodGuest, contractKind string, previousRecipes, previousTerrain map[string]bool, round int) tumblewoodPuzzle {
	layout := tumblewoodLayoutAdjectives[rng.Intn(len(tumblewoodLayoutAdjectives))] + " " + tumblewoodLayoutNouns[round-1]
	for attempt := 0; attempt < 64; attempt++ {
		route := tumblewoodGrowRoute(rng, 3+rng.Intn(4))
		sites := tumblewoodHabitatSites(route)
		guests, assigned, ok := tumblewoodAssignGuests(rng, identities, sites, previousRecipes)
		if !ok {
			continue
		}
		contract, ok := tumblewoodMakeContract(rng, contractKind, route, sites, assigned)
		if !ok || len(route)-1+len(assigned) > tumblewoodBudget {
			continue
		}
		free := tumblewoodFreeRocks(route, assigned)
		rockCount := 2 + rng.Intn(3)
		if len(free) < rockCount {
			continue
		}
		rng.Shuffle(len(free), func(i, j int) { free[i], free[j] = free[j], free[i] })
		rocks := append([]int(nil), free[:rockCount]...)
		sort.Ints(rocks)
		if previousTerrain[tumblewoodTerrainKey(rocks)] {
			continue
		}
		witness := tumblewoodWitness(route, assigned, rocks)
		probe := tumblewood{board: witness, guests: guests, contract: &contract}
		if probe.evaluate().Earned != 160 {
			continue
		}
		return tumblewoodPuzzle{layout, rocks, guests, contract, witness}
	}
	route := map[int]bool{tumblewoodGate: true, 17: true, 12: true, 7: true}
	sites := tumblewoodHabitatSites(route)
	guests, assigned := tumblewoodFallbackGuests(identities, previousRecipes)
	contract, ok := tumblewoodMakeContract(rng, contractKind, route, sites, assigned)
	if !ok {
		contract, _ = tumblewoodMakeContract(rng, "compact", route, sites, assigned)
	}
	free := tumblewoodFreeRocks(route, assigned)
	rocks := []int{free[0], free[1]}
	foundRocks := false
	for ai, a := range free {
		for _, b := range free[ai+1:] {
			candidate := []int{a, b}
			if !previousTerrain[tumblewoodTerrainKey(candidate)] {
				rocks = candidate
				foundRocks = true
				break
			}
		}
		if foundRocks {
			break
		}
	}
	return tumblewoodPuzzle{layout, rocks, guests, contract, tumblewoodWitness(route, assigned, rocks)}
}

func tumblewoodCheckContract(c *tumblewoodContract, board []string, paths, access map[int]bool, builtPaths int) *tumblewoodContractResult {
	if c == nil {
		return nil
	}
	progress, satisfied := 0, false
	var detail string
	switch c.Kind {
	case "compact":
		progress, satisfied = builtPaths, builtPaths <= c.Target
		detail = fmt.Sprintf("%d / %d path tiles used", progress, c.Target)
	case "landmark":
		if paths[c.Cell] && board[c.Cell] == "path" {
			progress = 1
			satisfied = true
		}
		detail = "Connect the marked tile to the gate"
		if satisfied {
			detail = "Marked trail reached"
		}
	case "diversity":
		kinds := map[string]bool{}
		for cell := range access {
			kinds[board[cell]] = true
		}
		progress = len(kinds)
		satisfied = progress >= c.Target
		detail = fmt.Sprintf("%d / %d reachable feature kinds", progress, c.Target)
	case "duo":
		for cell := range access {
			if board[cell] == c.Feature {
				progress++
			}
		}
		satisfied = progress >= c.Target
		detail = fmt.Sprintf("%d / %d reachable %s features", progress, c.Target, strings.ToLower(tumblewoodFeatureTitle(c.Feature)))
	case "budget":
		for _, tile := range board {
			if tile != "grass" && tile != "gate" && tile != "rock" {
				progress++
			}
		}
		satisfied = progress <= c.Target
		detail = fmt.Sprintf("%d / %d pieces built", progress, c.Target)
	}
	return &tumblewoodContractResult{Satisfied: satisfied, Progress: progress, Target: c.Target, Detail: detail}
}
