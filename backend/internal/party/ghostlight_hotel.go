package party

import (
	"fmt"
	"math/rand"
	"sort"
	"strings"
	"time"
)

const hotelRounds = 3
const hotelTurns = 3
const hotelSize = 4

type hotelProp struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Cell int    `json:"cell"`
	Tint string `json:"tint"`
}
type hotelRequest struct {
	Prop   string `json:"prop"`
	Name   string `json:"name"`
	Target int    `json:"target"`
	Via    *int   `json:"via,omitempty"`
	Guest  string `json:"guest"`
	Brief  string `json:"brief"`
	Tint   string `json:"tint"`
}
type hotelPlan struct {
	Kind string `json:"kind"`
	Prop string `json:"prop,omitempty"`
	From int    `json:"from,omitempty"`
	To   int    `json:"to,omitempty"`
}
type hotelReport struct {
	Player string `json:"player"`
	Text   string `json:"text"`
}
type hotelResult struct {
	Player    string        `json:"player"`
	Vote      string        `json:"vote"`
	Points    int           `json:"points"`
	Request   *hotelRequest `json:"request,omitempty"`
	Completed bool          `json:"completed"`
	Prankster bool          `json:"prankster"`
}
type ghostlightHotel struct {
	players      []string
	pranksters   []string
	rng          *rand.Rand
	round, turn  int
	phase, stage string
	prankster    string
	pranked      bool
	scores       map[string]int
	props        []hotelProp
	requests     map[string]hotelRequest
	plans        map[string]hotelPlan
	locks        map[string]bool
	votes        map[string]string
	privateNotes map[string]string
	feedback     map[string]string
	shared       map[string]bool
	reports      []hotelReport
	log          []string
	results      []hotelResult
	acted        map[string]bool
	fulfilled    int
	caught       bool
	themes       []hotelTheme
	theme        hotelTheme
	variants     map[string][]hotelVariant
	alibis       map[string]string
}

var hotelPropList = []hotelProp{
	{ID: "lamp", Name: "Golden Lantern"},
	{ID: "tea", Name: "Tea Tray"},
	{ID: "bag", Name: "Travel Satchel"},
	{ID: "key", Name: "Grand Key"},
	{ID: "flowers", Name: "Moonflowers"},
	{ID: "clock", Name: "Carriage Clock"},
	{ID: "parcel", Name: "Ribbon Parcel"},
	{ID: "bell", Name: "Desk Bell"},
}

func HotelAdjacent(a, b int) bool {
	if a < 0 || b < 0 || a >= hotelSize*hotelSize || b >= hotelSize*hotelSize {
		return false
	}
	ar, ac := a/hotelSize, a%hotelSize
	br, bc := b/hotelSize, b%hotelSize
	return (ar == br && (ac-bc == 1 || bc-ac == 1)) || (ac == bc && (ar-br == 1 || br-ar == 1))
}
func hotelCellName(i int) string { return fmt.Sprintf("%c%d", 'A'+rune(i/hotelSize), 1+i%hotelSize) }

func NewGhostlightHotel(players []string, seed int64) (Engine, error) {
	if len(players) < 4 || len(players) > 8 {
		return nil, fmt.Errorf("Ghostlight Hotel supports 4–8 players")
	}
	scores := map[string]int{}
	for _, p := range players {
		if strings.TrimSpace(p) == "" {
			return nil, fmt.Errorf("Invalid hotel player")
		}
		if _, exists := scores[p]; exists {
			return nil, fmt.Errorf("Duplicate hotel player")
		}
		scores[p] = 0
	}
	rng := rand.New(rand.NewSource(seed))
	e := &ghostlightHotel{players: append([]string(nil), players...), rng: rng, scores: scores}
	e.pranksters = append([]string(nil), players...)
	rng.Shuffle(len(e.pranksters), func(i, j int) { e.pranksters[i], e.pranksters[j] = e.pranksters[j], e.pranksters[i] })
	e.themes = append([]hotelTheme(nil), hotelThemes...)
	rng.Shuffle(len(e.themes), func(i, j int) { e.themes[i], e.themes[j] = e.themes[j], e.themes[i] })
	e.variants = map[string][]hotelVariant{}
	for _, p := range hotelPropList {
		variants := append([]hotelVariant(nil), hotelVariants[p.ID]...)
		rng.Shuffle(len(variants), func(i, j int) { variants[i], variants[j] = variants[j], variants[i] })
		e.variants[p.ID] = variants
	}
	e.newShift()
	return e, nil
}
func (e *ghostlightHotel) newShift() {
	e.round++
	e.turn = 1
	e.phase = "playing"
	e.stage = "service"
	e.prankster = e.pranksters[e.round-1]
	e.pranked = false
	e.caught = false
	e.fulfilled = 0
	e.theme = e.themes[e.round-1]
	e.props = append([]hotelProp(nil), hotelPropList...)
	for i, p := range e.props {
		v := e.variants[p.ID][e.round-1]
		e.props[i].Name = v.Name
		e.props[i].Tint = v.Tint
	}
	e.rng.Shuffle(len(e.props), func(i, j int) { e.props[i], e.props[j] = e.props[j], e.props[i] })
	e.requests = map[string]hotelRequest{}
	e.plans = map[string]hotelPlan{}
	e.locks = map[string]bool{}
	e.votes = map[string]string{}
	e.privateNotes = map[string]string{}
	e.feedback = map[string]string{}
	e.shared = map[string]bool{}
	e.reports = []hotelReport{}
	e.log = []string{e.theme.Brief}
	e.results = []hotelResult{}
	e.acted = map[string]bool{}
	// Request routes are independent of roster and public props ordering.
	count := len(e.players) - 1
	long := e.round
	if long > 8-count {
		long = 8 - count
	}
	routes, ok := hotelRoutes(e.rng, count, long)
	if !ok {
		routes, ok = hotelRoutes(e.rng, count, 0)
	}
	if !ok { // Guaranteed fallback: disjoint horizontal dominoes.
		routes = nil
		for i := 0; i < count; i++ {
			routes = append(routes, []int{2 * i, 2*i + 1})
		}
	}
	e.rng.Shuffle(len(routes), func(i, j int) { routes[i], routes[j] = routes[j], routes[i] })
	staff := []string{}
	for _, p := range e.players {
		if p != e.prankster {
			staff = append(staff, p)
		}
	}
	e.rng.Shuffle(len(staff), func(i, j int) { staff[i], staff[j] = staff[j], staff[i] })
	used := map[int]bool{}
	for idx, p := range staff {
		route := routes[idx]
		for _, cell := range route {
			used[cell] = true
		}
		prop := e.props[idx]
		e.props[idx].Cell = route[0]
		req := hotelRequest{Prop: prop.ID, Name: prop.Name, Target: route[len(route)-1], Guest: e.theme.Guest, Brief: e.theme.Request, Tint: prop.Tint}
		if len(route) == 3 {
			via := route[1]
			req.Via = &via
		}
		e.requests[p] = req
	}
	empty := []int{}
	for cell := 0; cell < 16; cell++ {
		if !used[cell] {
			empty = append(empty, cell)
		}
	}
	e.rng.Shuffle(len(empty), func(i, j int) { empty[i], empty[j] = empty[j], empty[i] })
	for i := count; i < len(e.props); i++ {
		e.props[i].Cell = empty[i-count]
	}
	// Sort only after private assignment. Public prop order conveys no request or role information.
	sort.Slice(e.props, func(i, j int) bool { return e.props[i].ID < e.props[j].ID })
	// Each honest report clears a different honest bellhop, no self-alibis.
	// The prankster's truthful-looking report clears a duplicate honest bellhop.
	e.alibis = map[string]string{}
	alibiOrder := append([]string(nil), staff...)
	// Randomly permute staff, then a nonzero rotation produces a derangement.
	e.rng.Shuffle(len(alibiOrder), func(i, j int) { alibiOrder[i], alibiOrder[j] = alibiOrder[j], alibiOrder[i] })
	shift := 1 + e.rng.Intn(len(alibiOrder)-1)
	for i, p := range alibiOrder {
		e.alibis[p] = alibiOrder[(i+shift)%len(alibiOrder)]
	}
	e.alibis[e.prankster] = alibiOrder[e.rng.Intn(len(alibiOrder))]
}
func (e *ghostlightHotel) propIndex(id string) int {
	for i, p := range e.props {
		if p.ID == id {
			return i
		}
	}
	return -1
}
func (e *ghostlightHotel) occupied(cell int) int {
	for i, p := range e.props {
		if p.Cell == cell {
			return i
		}
	}
	return -1
}
func (e *ghostlightHotel) fulfilledRequests() int {
	count := 0
	for _, r := range e.requests {
		if i := e.propIndex(r.Prop); i >= 0 && e.props[i].Cell == r.Target {
			count++
		}
	}
	return count
}
func (e *ghostlightHotel) inspectionNote(player string, cell int) string {
	// Every genuine report can contribute to the one remaining suspect;
	// no station or report format reveals the hidden role.
	return fmt.Sprintf("Hallway %s: ", hotelCellName(cell)) + fmt.Sprintf(e.theme.Alibi, e.alibis[player])
}
func copyHotelRequest(r hotelRequest) hotelRequest {
	if r.Via != nil {
		via := *r.Via
		r.Via = &via
	}
	return r
}
func copyHotelResults(in []hotelResult) []hotelResult {
	out := append([]hotelResult{}, in...)
	for i := range out {
		if out[i].Request != nil {
			r := copyHotelRequest(*out[i].Request)
			out[i].Request = &r
		}
	}
	return out
}
func (e *ghostlightHotel) Snapshot(viewer string) Snapshot {
	scores := map[string]int{}
	locked := []string{}
	for _, p := range e.players {
		scores[p] = e.scores[p]
		if e.locks[p] {
			locked = append(locked, p)
		}
	}
	data := map[string]any{
		"stage": e.stage, "night_title": e.theme.Title, "night_brief": e.theme.Brief, "turn": e.turn, "turn_total": hotelTurns, "size": hotelSize,
		"players": append([]string{}, e.players...), "props": append([]hotelProp{}, e.props...),
		"fulfilled": e.fulfilledRequests(), "request_total": len(e.requests), "log": append([]string{}, e.log...),
		"reports": append([]hotelReport{}, e.reports...),
	}
	if _, ok := e.scores[viewer]; ok && e.phase == "playing" {
		role := "bellhop"
		if viewer == e.prankster {
			role = "prankster"
			data["prank_used"] = e.pranked
		} else {
			data["request"] = copyHotelRequest(e.requests[viewer])
		}
		data["role"] = role
		data["note"] = e.privateNotes[viewer]
		data["plan_feedback"] = e.feedback[viewer]
		data["note_shared"] = e.shared[viewer]
		if own, ok := e.plans[viewer]; ok {
			data["own_plan"] = own
		}
		if own, ok := e.votes[viewer]; ok {
			data["own_vote"] = own
		}
	}
	instruction := "Move one prop, inspect a hallway, secure a completed delivery, or wait. Plans resolve together."
	if e.stage == "deduction" {
		instruction = "The final bell rings. Compare reports and vote for the secret prankster."
	}
	if e.phase != "playing" {
		instruction = "The hotel audit reveals the requests, votes and surprise prankster."
		data["prankster"] = e.prankster
		data["caught"] = e.caught
		data["prank_happened"] = e.pranked
		data["results"] = copyHotelResults(e.results)
	}
	return Snapshot{Round: e.round, Total: hotelRounds, Phase: e.phase, Title: "Ghostlight Hotel", Instruction: instruction, Scores: scores, Locked: locked, Data: data}
}

func (e *ghostlightHotel) Act(player string, a Action) error {
	if _, ok := e.scores[player]; !ok || e.phase != "playing" || e.locks[player] {
		return fmt.Errorf("Hotel action is closed")
	}
	if a.Kind == "share_note" {
		if e.privateNotes[player] == "" || e.shared[player] {
			return fmt.Errorf("No new hallway report to share")
		}
		e.shared[player] = true
		e.reports = append(e.reports, hotelReport{player, e.privateNotes[player]})
		return nil
	}
	if e.stage == "deduction" {
		if a.Kind != "vote" {
			return fmt.Errorf("Vote for a hotel player")
		}
		if _, ok := e.scores[a.Choice]; !ok {
			return fmt.Errorf("Unknown hotel player")
		}
		e.votes[player] = a.Choice
		e.locks[player] = true
		return nil
	}
	if e.stage != "service" {
		return fmt.Errorf("The service bell has closed")
	}
	p := hotelPlan{Kind: a.Kind}
	switch a.Kind {
	case "move", "prank":
		i := e.propIndex(a.Choice)
		if i < 0 || !HotelAdjacent(e.props[i].Cell, a.Number) {
			return fmt.Errorf("Choose an adjacent hotel tile")
		}
		if a.Kind == "prank" {
			if player != e.prankster || e.pranked {
				return fmt.Errorf("Prank is unavailable")
			}
		} else if e.occupied(a.Number) >= 0 {
			return fmt.Errorf("Choose an empty tile")
		}
		p.Prop = a.Choice
		p.From = e.props[i].Cell
		p.To = a.Number
	case "inspect":
		if a.Number < 0 || a.Number >= hotelSize*hotelSize || e.privateNotes[player] != "" {
			return fmt.Errorf("One hallway report per case")
		}
		p.To = a.Number
	case "guard":
		req, ok := e.requests[player]
		if !ok || a.Choice != req.Prop || e.props[e.propIndex(req.Prop)].Cell != req.Target {
			return fmt.Errorf("Only your completed delivery can be secured")
		}
		p.Prop = req.Prop
		p.From = req.Target
		p.To = req.Target
	case "wait":
	default:
		return fmt.Errorf("Unknown hotel action")
	}
	e.plans[player] = p
	e.locks[player] = true
	if a.Kind != "wait" {
		e.acted[player] = true
	}
	return nil
}
func (e *ghostlightHotel) Ready() bool { return e.phase == "playing" && len(e.locks) == len(e.players) }
func (e *ghostlightHotel) Advance() {
	if e.phase == "done" {
		return
	}
	if e.phase == "reveal" {
		if e.round >= hotelRounds {
			e.phase = "done"
			e.stage = "done"
		} else {
			e.newShift()
		}
		return
	}
	if e.stage == "service" {
		// Secure deliveries before moving anything. The one secret prank
		// resolves first unless a guarded delivery blocks it. Ordinary competing
		// moves rotate priority and fizzle safely rather than corrupting occupancy.
		shift := (e.turn + e.round - 2) % len(e.players)
		events := []string{}
		e.feedback = map[string]string{}
		protected := map[string]bool{}
		for _, p := range e.players {
			plan, ok := e.plans[p]
			if !ok {
				continue
			}
			if plan.Kind == "guard" {
				req, valid := e.requests[p]
				if valid && req.Prop == plan.Prop && e.props[e.propIndex(req.Prop)].Cell == req.Target {
					protected[req.Prop] = true
					e.feedback[p] = "Your completed delivery was secured for this shift."
					events = append(events, "A delivery was secured for the shift.")
				}
			}
		}
		// Apply prank before regular moves to give its one finite use a reliable
		// tactical purpose; guarding either occupied endpoint counters the prank.
		if plan, ok := e.plans[e.prankster]; ok && plan.Kind == "prank" && !e.pranked {
			i := e.propIndex(plan.Prop)
			other := e.occupied(plan.To)
			blocked := protected[plan.Prop] || (other >= 0 && protected[e.props[other].ID])
			if blocked {
				if e.turn < hotelTurns {
					e.feedback[e.prankster] = "A secured delivery stopped your prank. You may try again next shift."
				} else {
					e.feedback[e.prankster] = "A secured delivery stopped your final-shift prank."
				}
				events = append(events, "A secured delivery stopped a mysterious rattle.")
			} else if i >= 0 && e.props[i].Cell == plan.From && HotelAdjacent(plan.From, plan.To) {
				if other >= 0 {
					e.props[other].Cell = plan.From
				}
				e.props[i].Cell = plan.To
				e.pranked = true
				e.feedback[e.prankster] = "Your secret prank worked."
				events = append(events, "A mysterious rattle echoed through the lobby!")
			}
		}
		for j := range e.players {
			p := e.players[(j+shift)%len(e.players)]
			plan, ok := e.plans[p]
			if !ok {
				e.feedback[p] = "No plan was submitted before the bell."
				continue
			}
			switch plan.Kind {
			case "inspect":
				e.privateNotes[p] = e.inspectionNote(p, plan.To)
				e.feedback[p] = "Your hallway report is ready."
				events = append(events, "A staff member reviewed a hallway camera.")
			case "move":
				i := e.propIndex(plan.Prop)
				if i < 0 || e.props[i].Cell != plan.From || !HotelAdjacent(plan.From, plan.To) || e.occupied(plan.To) >= 0 || protected[plan.Prop] {
					e.feedback[p] = "Your trolley plan was interrupted. Choose a new route."
					events = append(events, "A trolley plan was interrupted.")
					continue
				}
				e.props[i].Cell = plan.To
				e.feedback[p] = fmt.Sprintf("%s reached %s.", e.props[i].Name, hotelCellName(plan.To))
				events = append(events, fmt.Sprintf("%s rolled to %s.", e.props[i].Name, hotelCellName(plan.To)))
			case "wait":
				e.feedback[p] = "You stepped back this service shift."
			}
		}
		if len(events) == 0 {
			events = append(events, "The lobby stayed quiet this service turn.")
		}
		// Public logs are anonymous. Do not emit them in the deterministic
		// player-resolution order: a client familiar with the rotation could
		// otherwise map a mysterious-rattle event straight to its author.
		sort.Strings(events)
		e.log = append(e.log, events...)
		if len(e.log) > 12 {
			e.log = append([]string{}, e.log[len(e.log)-12:]...)
		}
		e.plans = map[string]hotelPlan{}
		e.locks = map[string]bool{}
		if e.turn >= hotelTurns {
			e.stage = "deduction"
		} else {
			e.turn++
		}
		return
	}
	if e.stage != "deduction" {
		return
	}
	correct, cast := 0, 0
	for _, p := range e.players {
		if p != e.prankster {
			if v, ok := e.votes[p]; ok {
				cast++
				if v == e.prankster {
					correct++
				}
			}
		}
	}
	e.caught = correct*2 > len(e.players)-1
	e.fulfilled = e.fulfilledRequests()
	for _, p := range e.players {
		points := 0
		res := hotelResult{Player: p, Vote: e.votes[p], Prankster: p == e.prankster}
		if p == e.prankster {
			if e.pranked && e.votes[p] != "" && cast*2 >= len(e.players)-1 {
				if !e.caught {
					points += 100
				}
				if e.fulfilled < len(e.requests) {
					points += 50
				}
			}
		} else {
			req := e.requests[p]
			res.Request = &req
			res.Completed = e.props[e.propIndex(req.Prop)].Cell == req.Target
			if res.Completed && e.acted[p] {
				points += 100
			}
			if e.votes[p] == e.prankster {
				points += 50
			}
			if e.fulfilled == len(e.requests) && e.acted[p] {
				points += 20
			}
		}
		e.scores[p] += points
		res.Points = points
		e.results = append(e.results, res)
	}
	e.phase = "reveal"
	e.stage = "reveal"
}
func (e *ghostlightHotel) Duration() time.Duration {
	if e.phase == "done" {
		return 0
	}
	if e.phase == "reveal" {
		return 12 * time.Second
	}
	if e.stage == "deduction" {
		return 30 * time.Second
	}
	return 45 * time.Second
}
