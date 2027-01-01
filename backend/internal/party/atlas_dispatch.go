package party

import (
	"fmt"
	"math/rand"
	"strings"
	"time"
)

const atlasMissionCount = 3

type dispatchRoute struct {
	ID        string   `json:"id"`
	Countries []string `json:"countries"`
}

type dispatchMission struct {
	start, destination, checkpoint string
	closed                         [2]string
	budget                         int
	routes                         []dispatchRoute
	costs                          map[string]int
}

// Curated routes use land adjacency between undisputed country pairs in the
// puzzle. Fuel is an abstract game cost, not travel advice or a real distance.
func dispatchMissions() []dispatchMission {
	return []dispatchMission{
		{
			start: "France", destination: "Poland", checkpoint: "Switzerland", closed: [2]string{"Switzerland", "Austria"}, budget: 9,
			routes: []dispatchRoute{
				{"A", []string{"France", "Switzerland", "Italy", "Austria", "Czechia", "Poland"}},
				{"B", []string{"France", "Germany", "Poland"}},
				{"C", []string{"France", "Switzerland", "Austria", "Czechia", "Poland"}},
				{"D", []string{"France", "Switzerland", "Italy", "Austria", "Slovakia", "Poland"}},
			}, costs: map[string]int{"A": 8, "B": 4, "C": 6, "D": 9},
		},
		{
			start: "Portugal", destination: "Germany", checkpoint: "Belgium", closed: [2]string{"France", "Belgium"}, budget: 9,
			routes: []dispatchRoute{
				{"A", []string{"Portugal", "Spain", "France", "Luxembourg", "Belgium", "Germany"}},
				{"B", []string{"Portugal", "Spain", "France", "Germany"}},
				{"C", []string{"Portugal", "Spain", "France", "Belgium", "Germany"}},
				{"D", []string{"Portugal", "Spain", "France", "Luxembourg", "Belgium", "Netherlands", "Germany"}},
			}, costs: map[string]int{"A": 7, "B": 4, "C": 5, "D": 9},
		},
		{
			start: "Brazil", destination: "Chile", checkpoint: "Bolivia", closed: [2]string{"Bolivia", "Chile"}, budget: 7,
			routes: []dispatchRoute{
				{"A", []string{"Brazil", "Bolivia", "Argentina", "Chile"}},
				{"B", []string{"Brazil", "Argentina", "Chile"}},
				{"C", []string{"Brazil", "Bolivia", "Chile"}},
				{"D", []string{"Brazil", "Bolivia", "Peru", "Chile"}},
			}, costs: map[string]int{"A": 6, "B": 4, "C": 3, "D": 7},
		},
		{
			start: "India", destination: "Vietnam", checkpoint: "Laos", closed: [2]string{"Myanmar", "Laos"}, budget: 9,
			routes: []dispatchRoute{
				{"A", []string{"India", "Myanmar", "Thailand", "Laos", "Vietnam"}},
				{"B", []string{"India", "Myanmar", "Thailand", "Cambodia", "Vietnam"}},
				{"C", []string{"India", "Myanmar", "Laos", "Vietnam"}},
				{"D", []string{"India", "Myanmar", "Thailand", "Laos", "Cambodia", "Vietnam"}},
			}, costs: map[string]int{"A": 7, "B": 6, "C": 5, "D": 9},
		},
		{
			start: "Austria", destination: "France", checkpoint: "Belgium", closed: [2]string{"Germany", "Belgium"}, budget: 9,
			routes: []dispatchRoute{
				{"A", []string{"Austria", "Germany", "Netherlands", "Belgium", "France"}},
				{"B", []string{"Austria", "Switzerland", "France"}},
				{"C", []string{"Austria", "Germany", "Belgium", "France"}},
				{"D", []string{"Austria", "Germany", "Luxembourg", "Belgium", "France"}},
			}, costs: map[string]int{"A": 7, "B": 3, "C": 5, "D": 8},
		},
	}
}

// Validate the small, explicit land graph (and mission constraints) once when
// constructing an engine. This deliberately excludes contested endpoints.
func dispatchAdjacent(a, b string) bool {
	edges := [][2]string{
		{"France", "Switzerland"}, {"Switzerland", "Italy"}, {"Italy", "Austria"}, {"Austria", "Czechia"}, {"Czechia", "Poland"},
		{"France", "Germany"}, {"Germany", "Poland"}, {"Switzerland", "Austria"}, {"Austria", "Slovakia"}, {"Slovakia", "Poland"},
		{"Portugal", "Spain"}, {"Spain", "France"}, {"France", "Luxembourg"}, {"Luxembourg", "Belgium"}, {"Belgium", "Germany"},
		{"France", "Belgium"}, {"Belgium", "Netherlands"}, {"Netherlands", "Germany"}, {"Brazil", "Bolivia"}, {"Bolivia", "Argentina"},
		{"Argentina", "Chile"}, {"Brazil", "Argentina"}, {"Bolivia", "Chile"}, {"Bolivia", "Peru"}, {"Peru", "Chile"},
		{"India", "Myanmar"}, {"Myanmar", "Thailand"}, {"Thailand", "Laos"}, {"Laos", "Vietnam"}, {"Thailand", "Cambodia"},
		{"Cambodia", "Vietnam"}, {"Myanmar", "Laos"}, {"Laos", "Cambodia"}, {"Austria", "Germany"}, {"Germany", "Luxembourg"},
	}
	for _, e := range edges {
		if (e[0] == a && e[1] == b) || (e[0] == b && e[1] == a) {
			return true
		}
	}
	return false
}

func dispatchRouteResult(m dispatchMission, r dispatchRoute) (bool, []string) {
	problems := []string{}
	if len(r.Countries) < 2 || r.Countries[0] != m.start || r.Countries[len(r.Countries)-1] != m.destination {
		problems = append(problems, "Wrong start or destination.")
	}
	visitedCheckpoint := false
	closed := false
	for i, c := range r.Countries {
		if c == m.checkpoint {
			visitedCheckpoint = true
		}
		if i == 0 {
			continue
		}
		p := r.Countries[i-1]
		if !dispatchAdjacent(p, c) {
			problems = append(problems, "A route leg is not adjacent.")
		}
		if (p == m.closed[0] && c == m.closed[1]) || (p == m.closed[1] && c == m.closed[0]) {
			closed = true
		}
	}
	if !visitedCheckpoint {
		problems = append(problems, "Missed checkpoint: "+m.checkpoint+".")
	}
	if closed {
		problems = append(problems, fmt.Sprintf("Closed route: %s – %s.", m.closed[0], m.closed[1]))
	}
	cost, ok := m.costs[r.ID]
	if !ok || cost < 1 || cost > m.budget {
		problems = append(problems, "Exceeds the fuel budget.")
	}
	return len(problems) == 0, problems
}

// Create seeded mission variants from the already validated land graph.
// A candidate must leave one or two valid routes, and both the checkpoint and
// closure must rule out routes independently. This avoids memorizing a fixed
// route letter or a single solution for a particular start/destination.
func varyDispatchMission(original dispatchMission, rng *rand.Rand) dispatchMission {
	checkpoints := []string{}
	closedEdges := [][2]string{}
	for _, route := range original.routes {
		for i, country := range route.Countries {
			if i > 0 && i < len(route.Countries)-1 {
				checkpoints = append(checkpoints, country)
			}
			if i > 0 {
				closedEdges = append(closedEdges, [2]string{route.Countries[i-1], country})
			}
		}
	}
	if len(checkpoints) == 0 || len(closedEdges) == 0 {
		return original
	}
	for attempt := 0; attempt < 80; attempt++ {
		v := original
		v.checkpoint = checkpoints[rng.Intn(len(checkpoints))]
		v.closed = closedEdges[rng.Intn(len(closedEdges))]
		v.costs = map[string]int{}
		for _, r := range v.routes {
			v.costs[r.ID] = len(r.Countries) - 1 + rng.Intn(4) + 1
		}
		v.budget = 3 + rng.Intn(8)
		valid, missed, closed := 0, 0, 0
		for _, r := range v.routes {
			ok, problems := dispatchRouteResult(v, r)
			if ok {
				valid++
			}
			for _, problem := range problems {
				if strings.HasPrefix(problem, "Missed checkpoint:") {
					missed++
				}
				if strings.HasPrefix(problem, "Closed route:") {
					closed++
				}
			}
		}
		if valid >= 1 && valid <= 2 && missed > 0 && closed > 0 {
			return v
		}
	}
	return original
}

type dispatchBrief struct {
	Role  string   `json:"role"`
	Clues []string `json:"clues"`
}

type dispatchReveal struct {
	Selected   string            `json:"selected"`
	Votes      map[string]string `json:"votes"`
	Success    bool              `json:"success"`
	Earned     int               `json:"earned"`
	Problems   []string          `json:"problems"`
	Checkpoint string            `json:"checkpoint"`
	Closed     []string          `json:"closed"`
	Budget     int               `json:"budget"`
	Costs      map[string]int    `json:"costs"`
	Optimal    []string          `json:"optimal"`
}

type atlasDispatch struct {
	players   []string
	missions  []dispatchMission
	round     int
	phase     string
	choices   map[string]string
	shared    map[string]bool
	scores    map[string]int
	successes int
	reveal    *dispatchReveal
}

// NewAtlasDispatch uses a seeded sequence of missions; there are no synthetic
// players and no client-provided scores or map facts.
func NewAtlasDispatch(players []string, seed int64) (Engine, error) {
	if len(players) < 1 || len(players) > 6 {
		return nil, fmt.Errorf("Atlas Dispatch supports 1–6 players")
	}
	seen := map[string]bool{}
	for _, p := range players {
		if strings.TrimSpace(p) == "" || seen[p] {
			return nil, fmt.Errorf("invalid or duplicate player")
		}
		seen[p] = true
	}
	missions := dispatchMissions()
	for _, m := range missions {
		solvable := false
		for _, r := range m.routes {
			ok, problems := dispatchRouteResult(m, r)
			for _, p := range problems {
				if p == "A route leg is not adjacent." || p == "Wrong start or destination." {
					return nil, fmt.Errorf("invalid Atlas Dispatch route %s", r.ID)
				}
			}
			solvable = solvable || ok
		}
		if !solvable {
			return nil, fmt.Errorf("unsolvable Atlas Dispatch mission")
		}
	}
	rng := rand.New(rand.NewSource(seed))
	rng.Shuffle(len(missions), func(i, j int) { missions[i], missions[j] = missions[j], missions[i] })
	missions = missions[:atlasMissionCount]
	for i := range missions {
		missions[i] = varyDispatchMission(missions[i], rng)
		// Randomize option labels so no letter is always optimal. Preserve costs.
		routes := missions[i].routes
		rng.Shuffle(len(routes), func(a, b int) { routes[a], routes[b] = routes[b], routes[a] })
		costs := map[string]int{}
		for j := range routes {
			id := string(rune('A' + j))
			costs[id] = missions[i].costs[routes[j].ID]
			routes[j].ID = id
		}
		missions[i].costs = costs
	}
	e := &atlasDispatch{players: append([]string(nil), players...), missions: missions, phase: "playing", choices: map[string]string{}, shared: map[string]bool{}, scores: map[string]int{}}
	for _, p := range e.players {
		e.scores[p] = 0
	}
	return e, nil
}

func (e *atlasDispatch) playerIndex(player string) int {
	for i, p := range e.players {
		if p == player {
			return i
		}
	}
	return -1
}

func (e *atlasDispatch) brief(player string) *dispatchBrief {
	idx := e.playerIndex(player)
	if idx < 0 {
		return nil
	}
	m := e.missions[e.round]
	// Rotate roles each mission. Assign clue types round-robin so every clue
	// always has an owner, including when the room contains only two people.
	clues := []string{
		"Your route must visit " + m.checkpoint + ".",
		fmt.Sprintf("The %s – %s connection is closed.", m.closed[0], m.closed[1]),
		fmt.Sprintf("Fuel budget: %d. Costs: A=%d, B=%d, C=%d, D=%d.", m.budget, m.costs["A"], m.costs["B"], m.costs["C"], m.costs["D"]),
	}
	roles := []string{"Navigator", "Dispatcher", "Quartermaster"}
	out := &dispatchBrief{Role: "Expedition crew", Clues: []string{}}
	assigned := []string{}
	for i, c := range clues {
		if (i+e.round)%len(e.players) == idx {
			out.Clues = append(out.Clues, c)
			assigned = append(assigned, roles[i])
		}
	}
	// In larger groups, everyone gets a meaningful role to contribute.
	if len(out.Clues) == 0 {
		which := (idx + e.round) % len(clues)
		out.Clues = append(out.Clues, clues[which])
		assigned = append(assigned, roles[which])
	}
	if len(e.players) == 1 {
		out.Role = "Expedition lead"
	} else {
		out.Role = strings.Join(assigned, " / ")
	}
	return out
}

func (e *atlasDispatch) Snapshot(viewer string) Snapshot {
	m := e.missions[e.round]
	scores := map[string]int{}
	locked := []string{}
	shared := map[string]dispatchBrief{}
	routes := []dispatchRoute{}
	for _, r := range m.routes {
		routes = append(routes, dispatchRoute{ID: r.ID, Countries: append([]string(nil), r.Countries...)})
	}
	for _, p := range e.players {
		scores[p] = e.scores[p]
		if _, ok := e.choices[p]; ok {
			locked = append(locked, p)
		}
		if e.shared[p] {
			shared[p] = *e.brief(p)
		}
	}
	data := map[string]any{
		"start": m.start, "destination": m.destination, "routes": routes, "sharedBriefs": shared,
		"missionsSucceeded": e.successes, "missionsRequired": 2,
		"captain": e.players[e.round%len(e.players)],
	}
	if brief := e.brief(viewer); brief != nil {
		data["brief"] = brief
		if choice, ok := e.choices[viewer]; ok {
			data["yourChoice"] = choice
		}
		data["briefShared"] = e.shared[viewer]
	}
	if e.phase != "playing" && e.reveal != nil {
		r := *e.reveal
		r.Votes = map[string]string{}
		for p, v := range e.reveal.Votes {
			r.Votes[p] = v
		}
		r.Costs = map[string]int{}
		for k, v := range e.reveal.Costs {
			r.Costs[k] = v
		}
		r.Problems = append([]string{}, e.reveal.Problems...)
		r.Optimal = append([]string{}, e.reveal.Optimal...)
		r.Closed = append([]string{}, e.reveal.Closed...)
		data["result"] = &r
	}
	if e.phase == "done" {
		data["won"] = e.successes >= 2
	}
	return Snapshot{
		Round: e.round + 1, Total: len(e.missions), Phase: e.phase, Title: "Atlas Dispatch",
		Instruction: "Compare mission briefs, share intelligence and lock a route together. Most votes win; the captain breaks ties.",
		Scores:      scores, Locked: locked, Data: data,
	}
}

func (e *atlasDispatch) Act(player string, action Action) error {
	if e.playerIndex(player) < 0 {
		return fmt.Errorf("not an expedition member")
	}
	if e.phase != "playing" {
		return fmt.Errorf("mission is not accepting actions")
	}
	if action.Number != 0 || len(action.Choices) != 0 || action.Text != "" || (action.Kind == "share" && action.Choice != "") {
		return fmt.Errorf("invalid Atlas Dispatch action payload")
	}
	switch action.Kind {
	case "share":
		if e.shared[player] {
			return fmt.Errorf("brief already shared")
		}
		e.shared[player] = true
	case "route":
		if _, ok := e.choices[player]; ok {
			return fmt.Errorf("route already locked")
		}
		for _, route := range e.missions[e.round].routes {
			if route.ID == action.Choice {
				e.choices[player] = action.Choice
				return nil
			}
		}
		return fmt.Errorf("unknown route")
	default:
		return fmt.Errorf("invalid Atlas Dispatch action")
	}
	return nil
}

func (e *atlasDispatch) Ready() bool { return e.phase == "playing" && len(e.choices) == len(e.players) }

func (e *atlasDispatch) Advance() {
	switch e.phase {
	case "playing":
		m := e.missions[e.round]
		counts := map[string]int{}
		votes := map[string]string{}
		for _, p := range e.players {
			if c, ok := e.choices[p]; ok {
				counts[c]++
				votes[p] = c
			}
		}
		selected := ""
		bestCount := 0
		// Stable alphabetic tie resolution if the rotating captain did not
		// choose one of the tied options.
		for _, id := range []string{"A", "B", "C", "D"} {
			if counts[id] > bestCount {
				bestCount = counts[id]
				selected = id
			}
		}
		captainChoice := e.choices[e.players[e.round%len(e.players)]]
		if bestCount > 0 && counts[captainChoice] == bestCount {
			selected = captainChoice
		}
		r := &dispatchReveal{Selected: selected, Votes: votes, Problems: []string{}, Checkpoint: m.checkpoint, Closed: []string{m.closed[0], m.closed[1]}, Budget: m.budget, Costs: map[string]int{}, Optimal: []string{}}
		bestFuel := int(^uint(0) >> 1)
		for _, route := range m.routes {
			ok, _ := dispatchRouteResult(m, route)
			if ok && m.costs[route.ID] < bestFuel {
				bestFuel = m.costs[route.ID]
			}
			r.Costs[route.ID] = m.costs[route.ID]
		}
		for _, id := range []string{"A", "B", "C", "D"} {
			for _, route := range m.routes {
				if route.ID != id {
					continue
				}
				ok, _ := dispatchRouteResult(m, route)
				if ok && m.costs[id] == bestFuel {
					r.Optimal = append(r.Optimal, id)
				}
				if id == selected {
					r.Success, r.Problems = dispatchRouteResult(m, route)
				}
			}
		}
		if selected == "" {
			r.Problems = append(r.Problems, "No route was locked before the deadline.")
		}
		if r.Success {
			e.successes++
			r.Earned = 3
			if m.costs[selected] == bestFuel {
				r.Earned += 2
			}
			for _, p := range e.players {
				e.scores[p] += r.Earned
			}
		}
		e.reveal = r
		e.phase = "reveal"
	case "reveal":
		if e.round+1 == len(e.missions) {
			e.phase = "done"
			return
		}
		e.round++
		e.choices = map[string]string{}
		e.shared = map[string]bool{}
		e.reveal = nil
		e.phase = "playing"
	}
}
func (e *atlasDispatch) Duration() time.Duration {
	switch e.phase {
	case "playing":
		return 70 * time.Second
	case "reveal":
		return 10 * time.Second
	default:
		return 0
	}
}
