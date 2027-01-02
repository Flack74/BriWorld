package party

import (
	"fmt"
	"math/rand"
	"strings"
	"time"
)

const (
	tumblewoodSize   = 5
	tumblewoodGate   = 22
	tumblewoodRounds = 3
	tumblewoodBudget = 16
)

type tumblewoodGuest struct {
	ID           string    `json:"id"`
	Name         string    `json:"name"`
	Animal       string    `json:"animal"`
	Wish         string    `json:"wish"`
	Features     [2]string `json:"features"`
	Zone         string    `json:"zone"`
	PairDistance int       `json:"pair_distance"`
}
type tumblewoodVisit struct {
	Guest           tumblewoodGuest `json:"guest"`
	Satisfied       bool            `json:"satisfied"`
	Points          int             `json:"points"`
	Detail          string          `json:"detail"`
	FeatureReached  [2]bool         `json:"feature_reached"`
	ClosestDistance int             `json:"closest_distance,omitempty"`
}
type tumblewoodMove struct {
	Player   string `json:"player"`
	Kind     string `json:"kind"`
	Tile     string `json:"tile"`
	Cell     int    `json:"cell"`
	Revision int    `json:"revision"`
}
type tumblewoodResult struct {
	Visits         []tumblewoodVisit         `json:"visits"`
	Earned         int                       `json:"earned"`
	Bonus          int                       `json:"bonus"`
	GuestsHappy    int                       `json:"guests_happy"`
	ConnectedPaths int                       `json:"connected_paths"`
	Contract       *tumblewoodContractResult `json:"contract,omitempty"`
}

var tumblewoodGuests = []tumblewoodGuest{
	{"fern", "Fern", "fox", "A shady reading nook", [2]string{"tree", "bench"}, "quiet", 2},
	{"poppy", "Poppy", "rabbit", "A little garden picnic", [2]string{"flowers", "bench"}, "any", 2},
	{"brook", "Brook", "otter", "A riverside nature walk", [2]string{"pond", "tree"}, "quiet", 2},
	{"pebble", "Pebble", "duck", "Wildflowers by the water", [2]string{"flowers", "pond"}, "near", 2},
	{"miso", "Miso", "cat", "A peaceful woodland snack", [2]string{"tree", "kiosk"}, "quiet", 2},
	{"clover", "Clover", "hedgehog", "A sunny café seat", [2]string{"kiosk", "bench"}, "near", 2},
	{"wren", "Wren", "bear", "A floral woodland stroll", [2]string{"flowers", "tree"}, "quiet", 2},
	{"kip", "Kip", "frog", "A waterside rest stop", [2]string{"pond", "bench"}, "near", 2},
}

var tumblewoodWeather = []string{"morning", "sunset", "spring-rain", "starlight", "golden-hour"}
var tumblewoodInitialStock = map[string]int{"path": 8, "tree": 3, "flowers": 3, "pond": 2, "bench": 3, "kiosk": 2}

type tumblewood struct {
	players         []string
	rng             *rand.Rand
	round           int
	phase           string
	board           []string
	terrain         []string
	owners          map[int]string
	stock           map[string]int
	guests          []tumblewoodGuest
	weather         string
	layout          string
	ready           map[string]bool
	scores          map[string]int
	result          *tumblewoodResult
	lastMove        *tumblewoodMove
	lastOwnMove     map[string]tumblewoodMove
	revision        int
	guestOrder      []int
	weatherOrder    []int
	contractOrder   []int
	previousRecipes map[string]bool
	previousTerrain map[string]bool
	contract        *tumblewoodContract
	witness         []string
}

func NewTumblewood(players []string, seed int64) (Engine, error) {
	if len(players) < 1 || len(players) > 4 {
		return nil, fmt.Errorf("Tumblewood supports 1–4 players")
	}
	seen := map[string]bool{}
	for _, p := range players {
		if strings.TrimSpace(p) == "" || seen[p] {
			return nil, fmt.Errorf("invalid or duplicate player")
		}
		seen[p] = true
	}
	e := &tumblewood{
		players: append([]string(nil), players...), rng: rand.New(rand.NewSource(seed)),
		round: 1, phase: "playing", scores: map[string]int{},
	}
	for _, p := range players {
		e.scores[p] = 0
	}
	// A full expedition visits three different terrains and skies and all
	// eight original characters; the ninth guest is a seeded returning friend.
	e.guestOrder = e.rng.Perm(len(tumblewoodGuests))
	e.weatherOrder = e.rng.Perm(len(tumblewoodWeather))
	e.contractOrder = e.rng.Perm(len(tumblewoodContractKinds))
	e.previousRecipes, e.previousTerrain = map[string]bool{}, map[string]bool{}
	e.reset()
	return e, nil
}
func (e *tumblewood) reset() {
	e.board = make([]string, tumblewoodSize*tumblewoodSize)
	e.terrain = make([]string, len(e.board))
	for i := range e.board {
		e.board[i] = "grass"
		e.terrain[i] = "meadow"
	}
	e.board[tumblewoodGate] = "gate"
	e.terrain[tumblewoodGate] = "entrance"
	identities := make([]tumblewoodGuest, 3)
	for i := range identities {
		identities[i] = tumblewoodGuests[e.guestOrder[((e.round-1)*3+i)%len(e.guestOrder)]]
	}
	puzzle := tumblewoodGeneratePuzzle(e.rng, identities, tumblewoodContractKinds[e.contractOrder[e.round-1]], e.previousRecipes, e.previousTerrain, e.round)
	e.layout, e.guests = puzzle.Layout, puzzle.Guests
	e.contract, e.witness = &puzzle.Contract, puzzle.Witness
	e.previousTerrain[tumblewoodTerrainKey(puzzle.Rocks)] = true
	for _, guest := range e.guests {
		e.previousRecipes[tumblewoodRecipe(guest)] = true
	}
	for _, idx := range puzzle.Rocks {
		e.board[idx] = "rock"
		e.terrain[idx] = "boulders"
	}
	e.stock = make(map[string]int, len(tumblewoodInitialStock))
	for k, v := range tumblewoodInitialStock {
		e.stock[k] = v
	}
	e.owners = map[int]string{}
	e.weather = tumblewoodWeather[e.weatherOrder[e.round-1]]
	e.ready = map[string]bool{}
	e.result = nil
	e.lastMove = nil
	e.lastOwnMove = make(map[string]tumblewoodMove, len(e.players))
	e.revision = 0
}
func tumblewoodNeighbours(cell int) []int {
	n := make([]int, 0, 4)
	if cell%tumblewoodSize > 0 {
		n = append(n, cell-1)
	}
	if cell%tumblewoodSize < tumblewoodSize-1 {
		n = append(n, cell+1)
	}
	if cell >= tumblewoodSize {
		n = append(n, cell-tumblewoodSize)
	}
	if cell < tumblewoodSize*(tumblewoodSize-1) {
		n = append(n, cell+tumblewoodSize)
	}
	return n
}
func tumblewoodDistance(a, b int) int {
	x := a%tumblewoodSize - b%tumblewoodSize
	y := a/tumblewoodSize - b/tumblewoodSize
	if x < 0 {
		x = -x
	}
	if y < 0 {
		y = -y
	}
	return x + y
}

// Reachability follows cardinal paths from the fixed entrance. A habitat can
// be visited only when it has an orthogonal neighbour on the reachable route.
func tumblewoodReach(board []string) (map[int]bool, map[int]bool) {
	paths := map[int]bool{tumblewoodGate: true}
	q := []int{tumblewoodGate}
	for i := 0; i < len(q); i++ {
		for _, n := range tumblewoodNeighbours(q[i]) {
			if board[n] == "path" && !paths[n] {
				paths[n] = true
				q = append(q, n)
			}
		}
	}
	access := map[int]bool{}
	for p := range paths {
		for _, n := range tumblewoodNeighbours(p) {
			if board[n] != "grass" && board[n] != "path" && board[n] != "rock" && board[n] != "gate" {
				access[n] = true
			}
		}
	}
	return paths, access
}
func (e *tumblewood) evaluate() *tumblewoodResult {
	paths, access := tumblewoodReach(e.board)
	r := &tumblewoodResult{Visits: make([]tumblewoodVisit, 0, len(e.guests)), ConnectedPaths: len(paths) - 1}
	for _, guest := range e.guests {
		near := false
		closest := 0
		first := []int{}
		second := []int{}
		for cell := range access {
			if !tumblewoodZoneAllows(guest.Zone, cell) {
				continue
			}
			if e.board[cell] == guest.Features[0] {
				first = append(first, cell)
			}
			if e.board[cell] == guest.Features[1] {
				second = append(second, cell)
			}
		}
		maxDistance := guest.PairDistance
		if maxDistance < 1 {
			maxDistance = 2
		}
		for _, a := range first {
			for _, b := range second {
				distance := tumblewoodDistance(a, b)
				if closest == 0 || distance < closest {
					closest = distance
				}
				if distance <= maxDistance {
					near = true
				}
			}
		}
		v := tumblewoodVisit{Guest: guest, Satisfied: near, FeatureReached: [2]bool{len(first) > 0, len(second) > 0}, ClosestDistance: closest}
		switch {
		case near:
			v.Points = 50
			v.Detail = "Both wishes reached, close together"
			if maxDistance == 1 {
				v.Detail = "Both wishes reached, side by side"
			}
			r.GuestsHappy++
		case len(first) > 0 && len(second) > 0:
			v.Points = 30
			v.Detail = fmt.Sprintf("Both reached, %d tiles apart; need %d or fewer", closest, maxDistance)
		case len(first) > 0 || len(second) > 0:
			v.Points = 15
			missing := guest.Features[0]
			if len(first) > 0 {
				missing = guest.Features[1]
			}
			v.Detail = fmt.Sprintf("One wish reached; connect %s in this area", strings.ToLower(tumblewoodFeatureTitle(missing)))
		default:
			v.Detail = "No reachable wish in the preferred area yet"
		}
		r.Earned += v.Points
		r.Visits = append(r.Visits, v)
	}
	builtPaths := 0
	for _, tile := range e.board {
		if tile == "path" {
			builtPaths++
		}
	}
	r.Contract = tumblewoodCheckContract(e.contract, e.board, paths, access, builtPaths)
	contractSatisfied := r.Contract != nil && r.Contract.Satisfied || r.Contract == nil && builtPaths <= 6
	if r.GuestsHappy == len(e.guests) && contractSatisfied {
		r.Bonus = 10
		r.Earned += r.Bonus
	}
	return r
}
func (e *tumblewood) Snapshot(viewer string) Snapshot {
	scores := make(map[string]int, len(e.scores))
	for k, v := range e.scores {
		scores[k] = v
	}
	locked := []string{}
	for _, p := range e.players {
		if e.ready[p] {
			locked = append(locked, p)
		}
	}
	instruction := "Build connected paths. Meet each guest’s feature, preferred zone and spacing wishes. Complete the ranger contract for a bonus."
	result := e.evaluate()
	if e.result != nil {
		copyResult := *e.result
		copyResult.Visits = append([]tumblewoodVisit(nil), e.result.Visits...)
		if e.result.Contract != nil {
			c := *e.result.Contract
			copyResult.Contract = &c
		}
		result = &copyResult
	}
	stock := map[string]int{}
	for k, v := range e.stock {
		stock[k] = v
	}
	paths, access := tumblewoodReach(e.board)
	reachable := []int{}
	habitats := []int{}
	for i := range e.board {
		if paths[i] {
			reachable = append(reachable, i)
		}
		if access[i] {
			habitats = append(habitats, i)
		}
	}
	owners := map[int]string{}
	for k, v := range e.owners {
		owners[k] = v
	}
	data := map[string]any{
		"size": tumblewoodSize, "gate": tumblewoodGate, "board": append([]string(nil), e.board...),
		"terrain": append([]string(nil), e.terrain...), "stock": stock, "guests": append([]tumblewoodGuest(nil), e.guests...),
		"weather": e.weather, "layout": e.layout, "budget": tumblewoodBudget, "budget_remaining": tumblewoodBudget - len(e.owners),
		"reachable": reachable, "accessible": habitats, "owners": owners, "revision": e.revision,
		"preview": result,
	}
	if e.contract != nil {
		contract := *e.contract
		data["contract"] = contract
	}
	if own, ok := e.lastOwnMove[viewer]; ok {
		data["own_move"] = own
	}
	if e.lastMove != nil {
		last := *e.lastMove
		data["last_move"] = last
	}
	if e.phase != "playing" {
		data["result"] = result
		instruction = "Your visitors have arrived. See which wishes you fulfilled."
	}
	return Snapshot{Round: e.round, Total: tumblewoodRounds, Phase: e.phase, Title: "Tumblewood", Instruction: instruction, Scores: scores, Locked: locked, Data: data}
}
func (e *tumblewood) Act(player string, a Action) error {
	if _, ok := e.scores[player]; !ok {
		return fmt.Errorf("unknown player")
	}
	if e.phase != "playing" {
		return fmt.Errorf("park is no longer open for building")
	}
	if e.ready[player] {
		return fmt.Errorf("you already opened the gates")
	}
	switch a.Kind {
	case "open":
		e.ready[player] = true
		return nil
	case "place":
		if a.Number < 0 || a.Number >= len(e.board) {
			return fmt.Errorf("invalid tile location")
		}
		if e.board[a.Number] != "grass" {
			return fmt.Errorf("choose an empty meadow tile")
		}
		if e.stock[a.Choice] < 1 {
			return fmt.Errorf("no pieces of that kind remain")
		}
		if len(e.owners) >= tumblewoodBudget {
			return fmt.Errorf("construction budget exhausted")
		}
		e.board[a.Number] = a.Choice
		e.owners[a.Number] = player
		e.stock[a.Choice]--
	case "remove":
		if a.Number < 0 || a.Number >= len(e.board) || e.owners[a.Number] != player {
			return fmt.Errorf("you can only remove pieces you placed")
		}
		tile := e.board[a.Number]
		e.stock[tile]++
		delete(e.owners, a.Number)
		e.board[a.Number] = "grass"
		a.Choice = tile
	default:
		return fmt.Errorf("unknown park action")
	}
	e.revision++
	e.lastMove = &tumblewoodMove{Player: player, Kind: a.Kind, Tile: a.Choice, Cell: a.Number, Revision: e.revision}
	e.lastOwnMove[player] = *e.lastMove
	return nil
}
func (e *tumblewood) Ready() bool {
	if e.phase != "playing" {
		return false
	}
	for _, p := range e.players {
		if !e.ready[p] {
			return false
		}
	}
	return true
}
func (e *tumblewood) Advance() {
	switch e.phase {
	case "playing":
		e.result = e.evaluate()
		for _, p := range e.players {
			e.scores[p] += e.result.Earned
		}
		e.phase = "reveal"
	case "reveal":
		if e.round >= tumblewoodRounds {
			e.phase = "done"
			return
		}
		e.round++
		e.phase = "playing"
		e.reset()
	}
}
func (e *tumblewood) Duration() time.Duration {
	switch e.phase {
	case "playing":
		return 90 * time.Second
	case "reveal":
		return 10 * time.Second
	default:
		return time.Second
	}
}
