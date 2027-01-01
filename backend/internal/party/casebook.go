package party

import (
	"fmt"
	"math/bits"
	"math/rand"
	"strconv"
	"time"
)

const caseRounds = 5
const caseTokens = 3
const caseEvidenceCount = 5

type caseTheme struct {
	title    string
	suspects [3]string
	places   [3]string
	objects  [3]string
}

// Fictional, nonviolent missing-item mysteries, with no real people or events.
var caseThemes = [...]caseTheme{
	{"The Observatory Mix-up", [3]string{"Alex", "Mira", "Sam"}, [3]string{"Dome", "Library", "Workshop"}, [3]string{"Compass", "Star chart", "Brass lens"}},
	{"The Museum After Hours", [3]string{"Nora", "Jules", "Kai"}, [3]string{"Gallery", "Atrium", "Archive"}, [3]string{"Amber seal", "Silver key", "Painted tile"}},
	{"The Railway Puzzle", [3]string{"Dev", "Leah", "Rory"}, [3]string{"Platform", "Ticket office", "Lounge"}, [3]string{"Pocket watch", "Travel journal", "Blue satchel"}},
	{"The Botanical Exchange", [3]string{"Iris", "Theo", "Mina"}, [3]string{"Greenhouse", "Pond", "Garden shed"}, [3]string{"Seed packet", "Plant label", "Copper watering can"}},
	{"The Midnight Market", [3]string{"Remy", "Zara", "Finn"}, [3]string{"Bookstall", "Tea shop", "Clock shop"}, [3]string{"Ceramic charm", "Map scroll", "Glass bead"}},
}

// Every assignment is a pair of permutations: each suspect occupies one place
// and carries one distinct object. Enumerating the 36 assignments is exact.
type caseAssignment struct{ places, objects [3]int }

var casePermutations = [...]([3]int){{0, 1, 2}, {0, 2, 1}, {1, 0, 2}, {1, 2, 0}, {2, 0, 1}, {2, 1, 0}}

func caseAssignments() []caseAssignment {
	a := make([]caseAssignment, 0, 36)
	for _, places := range casePermutations {
		for _, objects := range casePermutations {
			a = append(a, caseAssignment{places, objects})
		}
	}
	return a
}

// relation 0 = person/place, 1 = person/object, 2 = object/place.
type caseFact struct {
	relation, a, b int
	positive       bool
}

func (f caseFact) matches(x caseAssignment) bool {
	var actual bool
	switch f.relation {
	case 0:
		actual = x.places[f.a] == f.b
	case 1:
		actual = x.objects[f.a] == f.b
	case 2:
		for i, o := range x.objects {
			if o == f.a {
				actual = x.places[i] == f.b
				break
			}
		}
	}
	return actual == f.positive
}

func (f caseFact) text(t caseTheme) string {
	verb, carried := "was", "carried"
	if !f.positive {
		verb, carried = "was not", "did not carry"
	}
	switch f.relation {
	case 0:
		return fmt.Sprintf("%s %s at the %s.", t.suspects[f.a], verb, t.places[f.b])
	case 1:
		return fmt.Sprintf("%s %s the %s.", t.suspects[f.a], carried, t.objects[f.b])
	default:
		return fmt.Sprintf("The %s %s found at the %s.", t.objects[f.a], verb, t.places[f.b])
	}
}
func (f caseFact) label() string {
	return [...]string{"Witness statement", "Inventory record", "Scene report"}[f.relation]
}
func caseFactMask(f caseFact, a []caseAssignment) uint64 {
	var mask uint64
	for i, x := range a {
		if f.matches(x) {
			mask |= uint64(1) << i
		}
	}
	return mask
}
func caseSolve(facts []caseFact, a []caseAssignment) uint64 {
	mask := (uint64(1) << len(a)) - 1
	for _, f := range facts {
		mask &= caseFactMask(f, a)
	}
	return mask
}

type casePuzzle struct {
	theme  caseTheme
	answer caseAssignment
	target int
	public []caseFact
	hidden []caseFact
}

func caseTarget(x caseAssignment, target int) (int, int) {
	for i, o := range x.objects {
		if o == target {
			return i, x.places[i]
		}
	}
	return -1, -1
}
func caseTargetAmbiguous(mask uint64, a []caseAssignment, target int) bool {
	firstPerson, firstPlace := -1, -1
	for i, x := range a {
		if mask&(uint64(1)<<i) == 0 {
			continue
		}
		p, l := caseTarget(x, target)
		if firstPerson == -1 {
			firstPerson, firstPlace = p, l
		} else if p != firstPerson || l != firstPlace {
			return true
		}
	}
	return false
}

// Strong solvability: every combination of exactly three evidence cards must
// narrow the full logic grid to one answer, so no player can spend their budget
// on a dead end. Public clues alone must not reveal the requested deduction.
func newCasePuzzle(rng *rand.Rand, theme caseTheme) casePuzzle {
	a := caseAssignments()
	solution := a[rng.Intn(len(a))]
	target := rng.Intn(3)
	facts := make([]caseFact, 0, 27)
	for rel := 0; rel < 3; rel++ {
		for i := 0; i < 3; i++ {
			for j := 0; j < 3; j++ {
				f := caseFact{rel, i, j, true}
				f.positive = f.matches(solution)
				facts = append(facts, f)
			}
		}
	}
	masks := make([]uint64, len(facts))
	for i, f := range facts {
		masks[i] = caseFactMask(f, a)
	}
	for attempt := 0; attempt < 500; attempt++ {
		order := rng.Perm(len(facts))
		publicMask := masks[order[0]] & masks[order[1]]
		if !caseTargetAmbiguous(publicMask, a, target) {
			continue
		}
		valid := true
		for i := 2; i < 7 && valid; i++ {
			for j := i + 1; j < 7 && valid; j++ {
				for k := j + 1; k < 7; k++ {
					if bits.OnesCount64(publicMask&masks[order[i]]&masks[order[j]]&masks[order[k]]) != 1 {
						valid = false
						break
					}
				}
			}
		}
		if valid {
			p := casePuzzle{theme: theme, answer: solution, target: target, public: []caseFact{facts[order[0]], facts[order[1]]}, hidden: make([]caseFact, caseEvidenceCount)}
			for i := range p.hidden {
				p.hidden[i] = facts[order[i+2]]
			}
			return p
		}
	}
	// Guaranteed fallback: the public statements determine locations; the five
	// evidence cards cover three objects with at most two cards for any one
	// object, so any three documents determine at least two distinct objects.
	people := rng.Perm(3)
	a0, a1, a2 := people[0], people[1], people[2]
	public := []caseFact{{0, a0, solution.places[a0], true}, {0, a1, solution.places[a1], true}}
	hidden := []caseFact{{1, a0, solution.objects[a0], true}, {2, solution.objects[a0], solution.places[a0], true}, {1, a1, solution.objects[a1], true}, {2, solution.objects[a1], solution.places[a1], true}, {1, a2, solution.objects[a2], true}}
	rng.Shuffle(len(hidden), func(i, j int) { hidden[i], hidden[j] = hidden[j], hidden[i] })
	return casePuzzle{theme: theme, answer: solution, target: target, public: public, hidden: hidden}
}

type caseEvidenceCard struct {
	ID     string `json:"id"`
	Label  string `json:"label"`
	Opened bool   `json:"opened"`
	Text   string `json:"text,omitempty"`
}
type caseDeduction struct {
	Suspect string `json:"suspect"`
	Place   string `json:"place"`
}
type caseResult struct {
	Player       string `json:"player"`
	Suspect      string `json:"suspect,omitempty"`
	Place        string `json:"place,omitempty"`
	Points       int    `json:"points"`
	Correct      bool   `json:"correct"`
	EvidenceUsed int    `json:"evidence_used"`
}
type casebook struct {
	rng        *rand.Rand
	players    []string
	scores     map[string]int
	round      int
	phase      string
	puzzle     casePuzzle
	themeOrder []int
	opened     map[string]map[int]bool
	deductions map[string]caseDeduction
	results    []caseResult
}

func NewCasebook(players []string, seed int64) (Engine, error) {
	if len(players) < 1 || len(players) > 6 {
		return nil, fmt.Errorf("The Casebook requires 1–6 players")
	}
	c := &casebook{rng: rand.New(rand.NewSource(seed)), players: append([]string(nil), players...), scores: map[string]int{}, round: 1, phase: "playing"}
	for _, p := range players {
		if _, ok := c.scores[p]; ok || p == "" {
			return nil, fmt.Errorf("invalid player roster")
		}
		c.scores[p] = 0
	}
	c.themeOrder = c.rng.Perm(len(caseThemes))
	c.resetRound()
	return c, nil
}
func (c *casebook) resetRound() {
	c.puzzle = newCasePuzzle(c.rng, caseThemes[c.themeOrder[c.round-1]])
	c.opened = make(map[string]map[int]bool, len(c.players))
	for _, p := range c.players {
		c.opened[p] = map[int]bool{}
	}
	c.deductions = map[string]caseDeduction{}
	c.results = nil
}
func (c *casebook) solution() caseDeduction {
	p, l := caseTarget(c.puzzle.answer, c.puzzle.target)
	return caseDeduction{Suspect: c.puzzle.theme.suspects[p], Place: c.puzzle.theme.places[l]}
}
func (c *casebook) Snapshot(viewer string) Snapshot {
	scores := make(map[string]int, len(c.scores))
	locked := make([]string, 0, len(c.deductions))
	for _, p := range c.players {
		scores[p] = c.scores[p]
		if _, ok := c.deductions[p]; ok {
			locked = append(locked, p)
		}
	}
	t := c.puzzle.theme
	public := make([]string, len(c.puzzle.public))
	for i, f := range c.puzzle.public {
		public[i] = f.text(t)
	}
	cards := make([]caseEvidenceCard, len(c.puzzle.hidden))
	opened := c.opened[viewer]
	for i, f := range c.puzzle.hidden {
		card := caseEvidenceCard{ID: strconv.Itoa(i), Label: f.label(), Opened: opened[i]}
		if opened[i] || c.phase != "playing" {
			card.Text = f.text(t)
		}
		cards[i] = card
	}
	data := map[string]any{"case_title": t.title, "suspects": t.suspects, "places": t.places, "objects": t.objects, "target": t.objects[c.puzzle.target], "public_clues": public, "evidence": cards, "tokens": caseTokens - len(opened), "max_tokens": caseTokens}
	if deduction, ok := c.deductions[viewer]; ok {
		data["own_deduction"] = deduction
	}
	if c.phase != "playing" {
		data["solution"] = c.solution()
		data["results"] = append([]caseResult(nil), c.results...)
	}
	return Snapshot{Round: c.round, Total: caseRounds, Phase: c.phase, Title: "The Casebook", Instruction: "Each suspect visited one unique place and carried one unique object. Use the clues to find who carried the missing item and where. Open up to three evidence cards. A correct deduction earns 100 points, plus 10 for each unused token.", Scores: scores, Locked: locked, Data: data}
}
func (c *casebook) Act(player string, action Action) error {
	if _, ok := c.scores[player]; !ok {
		return fmt.Errorf("not an active player")
	}
	if c.phase != "playing" {
		return fmt.Errorf("deductions are closed")
	}
	if _, ok := c.deductions[player]; ok {
		return fmt.Errorf("deduction already locked")
	}
	if action.Number != 0 || action.Text != "" || (action.Kind == "inspect" && len(action.Choices) != 0) || (action.Kind == "deduce" && action.Choice != "") {
		return fmt.Errorf("invalid casebook action payload")
	}
	switch action.Kind {
	case "inspect":
		i, err := strconv.Atoi(action.Choice)
		if err != nil || i < 0 || i >= len(c.puzzle.hidden) {
			return fmt.Errorf("invalid evidence card")
		}
		if c.opened[player][i] {
			return fmt.Errorf("evidence already opened")
		}
		if len(c.opened[player]) >= caseTokens {
			return fmt.Errorf("no evidence tokens left")
		}
		c.opened[player][i] = true
		return nil
	case "deduce":
		if len(action.Choices) != 2 {
			return fmt.Errorf("select one suspect and one place")
		}
		personOK, placeOK := false, false
		for _, p := range c.puzzle.theme.suspects {
			if action.Choices[0] == p {
				personOK = true
			}
		}
		for _, l := range c.puzzle.theme.places {
			if action.Choices[1] == l {
				placeOK = true
			}
		}
		if !personOK || !placeOK {
			return fmt.Errorf("invalid deduction")
		}
		c.deductions[player] = caseDeduction{Suspect: action.Choices[0], Place: action.Choices[1]}
		return nil
	default:
		return fmt.Errorf("invalid casebook action")
	}
}
func (c *casebook) Ready() bool { return c.phase == "playing" && len(c.deductions) == len(c.players) }
func (c *casebook) Duration() time.Duration {
	if c.phase == "playing" {
		return 75 * time.Second
	}
	if c.phase == "reveal" {
		return 10 * time.Second
	}
	return 0
}
func (c *casebook) Advance() {
	switch c.phase {
	case "playing":
		solution := c.solution()
		c.results = make([]caseResult, 0, len(c.players))
		for _, p := range c.players {
			r := caseResult{Player: p, EvidenceUsed: len(c.opened[p])}
			if d, ok := c.deductions[p]; ok {
				r.Suspect, r.Place = d.Suspect, d.Place
				r.Correct = d == solution
				if r.Correct {
					r.Points = 100 + (caseTokens-r.EvidenceUsed)*10
					c.scores[p] += r.Points
				}
			}
			c.results = append(c.results, r)
		}
		c.phase = "reveal"
	case "reveal":
		if c.round == caseRounds {
			c.phase = "done"
			return
		}
		c.round++
		c.phase = "playing"
		c.resetRound()
	}
}
