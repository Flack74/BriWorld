package party

import (
	"errors"
	"fmt"
	"golang.org/x/text/cases"
	"golang.org/x/text/unicode/norm"
	"math/rand"
	"sort"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

type courtCase struct {
	Title    string       `json:"title"`
	Brief    string       `json:"brief"`
	Sides    [2]string    `json:"sides"`
	Evidence [2][3]string `json:"evidence"`
	Framing  [2][3]string `json:"framing"`
}

var courtCases = []courtCase{
	{"The missing moon biscuit", "A comet cafe's prize cookie vanished just before judging. A suspiciously crumb-covered moon rabbit blames gravity.", [2]string{"Gravity was guilty", "The rabbit ate it"},
		[2][3]string{{"A spoon floated into the ceiling", "A cloud of crumbs travelled upward", "The moon has weak gravity"}, {"A rabbit-sized bite mark", "A napkin with a carrot doodle", "A receipt for twelve cookies"}},
		[2][3]string{{"The cookie had no choice", "Physics has a long rap sheet", "We must defend all floating snacks"}, {"The crumbs speak for themselves", "A hungry rabbit is a compelling witness", "Justice is delicious"}}},
	{"The midnight orchestra", "A tiny frog band played a concert under a sleeping castle's windows. The castle's enchanted clock insists it was actually its own concert.", [2]string{"The frogs deserve an encore", "The clock deserves silence"},
		[2][3]string{{"A sold-out lily pad", "An autographed miniature trumpet", "A chart-topping croak symphony"}, {"A timetable marked midnight", "A pillow with musical notes", "A clockwork musician's schedule"}},
		[2][3]string{{"Music belongs to the pond", "A standing ovation is vital evidence", "A croak is a cultural treasure"}, {"A castle needs its beauty sleep", "Timekeeping is serious business", "Even trombones need bedtime"}}},
	{"The great umbrella race", "Two enchanted umbrellas raced down a street. One took off in the wind and insists this still counted as walking.", [2]string{"Flying counts as racing", "Only walking counts"},
		[2][3]string{{"A gust of exceptional enthusiasm", "A finish-line photo in the clouds", "An umbrella-shaped map of the skyline"}, {"A rulebook with footprints", "A puddle at the official start", "One pair of tiny running shoes"}},
		[2][3]string{{"Innovation must be rewarded", "It was aerodynamic enthusiasm", "The sky is an underused lane"}, {"Feet were clearly part of the contract", "The finish line is on the ground", "We cannot let every hat become a plane"}}},
	{"The crown of spoons", "A kingdom traditionally crowns a royal spoon. A fork turned up with a crown and declared itself the better utensil.", [2]string{"The spoon keeps the crown", "The fork earns the crown"},
		[2][3]string{{"An ancient soup scroll", "A ceremonial silver bowl", "A spoon-shaped royal portrait"}, {"Four extremely useful prongs", "A medal for noodle wrangling", "A flag made of spaghetti"}},
		[2][3]string{{"Soup is the foundation of society", "The ancient bowl has spoken", "Tradition is perfectly rounded"}, {"Four points beat one curve", "Noodles demand representation", "It is time for a sharper policy"}}},
	{"A cloud in the library", "A fluffy cloud wandered into a library and started raining on a weather atlas. It argues that the book was about rain.", [2]string{"Let the cloud read", "Keep the cloud outside"},
		[2][3]string{{"A valid library card", "An excellent forecast in the index", "A very punctual rainbow"}, {"A damp bookmark", "A soggy fiction shelf", "A sign saying dry reading room"}},
		[2][3]string{{"Clouds deserve knowledge too", "The atlas inspired artistic expression", "Every reader needs a quiet thunderstorm"}, {"Paper has strong feelings about water", "Umbrella parking is not optional", "The librarian cannot swim through chapter three"}}},
	{"The enchanted elevator", "A hotel elevator took guests to a room full of friendly dancing socks instead of the lobby. The elevator calls it a surprise upgrade.", [2]string{"The upgrade was brilliant", "A lobby should be a lobby"},
		[2][3]string{{"A five-star sock review", "A miniature disco ball", "A complimentary pair of slippers"}, {"A clearly marked L button", "A guest carrying breakfast", "A sign pointing toward reception"}},
		[2][3]string{{"Sock choreography is priceless", "Every journey deserves a surprise", "Five stars cannot be ignored"}, {"Breakfast has a destination", "Buttons should keep their promises", "The lobby is not a costume party"}}},
	{"The pancake parliament", "A stack of pancakes voted itself the tallest building in town. The local lighthouse is deeply unconvinced.", [2]string{"The pancake tower counts", "The lighthouse wins"},
		[2][3]string{{"A blueprint drawn in syrup", "A twelve-layer engineering diploma", "A tiny flag on the top pancake"}, {"A real foundation", "A lighthouse maintenance manual", "A certificate of permanent height"}},
		[2][3]string{{"Engineering can be delicious", "Architects must embrace breakfast", "The syrup holds it together"}, {"Buildings should survive brunch", "A tower is not a takeaway", "A beacon is a public service"}}},
	{"The haunted teapot", "A teapot claims it is haunted by a ghost that only appears when someone asks for a second cup.", [2]string{"The ghost is real", "It is just tea steam"},
		[2][3]string{{"A spectral tea cosy", "A receipt reading extra ghost", "A floating sugar cube"}, {"A kitchen thermometer", "A perfectly ordinary kettle", "A steamy photograph of a mug"}},
		[2][3]string{{"The sugar floated mysteriously", "Ghosts may also enjoy tea", "This is a paranormal afternoon"}, {"The laws of boiling water apply", "A kettle is not a portal", "The ghost is ninety percent humidity"}}},
	{"The invisible hat", "A tailor sold a hat that cannot be seen. At the royal hat parade, the hat was praised for its minimalist design.", [2]string{"It is an actual hat", "It is an empty head"},
		[2][3]string{{"A receipt for premium invisibility", "A photograph with a perfect silhouette", "A certificate of invisible feathers"}, {"An empty hat rack", "A very ordinary mirror", "A box labelled nothing inside"}},
		[2][3]string{{"Minimalism has reached perfection", "The feather is merely shy", "A receipt is a powerful witness"}, {"A hat should provide shade", "An empty rack says everything", "Fashion cannot run entirely on imagination"}}},
	{"The potato poet", "A potato submitted a poem to the town festival. All the lines are the word potato, and the judges call it daring.", [2]string{"A masterpiece", "A very repetitive poem"},
		[2][3]string{{"A signed volume of root poetry", "A round of applause from carrots", "A rhythm chart with twelve beats"}, {"A dictionary with other words", "A pencil that ran out of ideas", "A recipe card pretending to be a poem"}},
		[2][3]string{{"Repetition is an artistic choice", "Root vegetables need representation", "The rhythm is undeniably moving"}, {"Vocabulary matters", "The carrots were not impartial", "A recipe is not a sonnet"}}},
	{"The dragon taxi", "A tiny dragon offered a taxi service by flying customers one foot above the sidewalk. A bicycle argues its route was faster.", [2]string{"The dragon wins on style", "The bicycle wins on service"},
		[2][3]string{{"A panoramic ankle-high view", "A boarding pass with scales", "A customer review: delightfully warm"}, {"A clearly marked bike lane", "A reliable route map", "Two neatly serviced wheels"}},
		[2][3]string{{"Luxury is a state of mind", "Flying at any height is premium", "Dragon-powered commuting is wonderful"}, {"Timetables should mean something", "Two wheels are dependable", "The route is the real service"}}},
	{"The reluctant treasure chest", "A treasure chest refuses to open because it likes being mysterious. A pirate museum wants to display its contents.", [2]string{"Respect the chest's mystery", "Open the exhibit"},
		[2][3]string{{"A mystery-themed museum ticket", "A collection of unopened letters", "A sign saying suspense included"}, {"A museum collection ledger", "A key with a tiny label", "A glass display case waiting politely"}},
		[2][3]string{{"Mystery is part of the experience", "A suspenseful exhibit is valuable", "Unopened objects have charm"}, {"Visitors bought content tickets", "A key was made for a lock", "The glass case deserves a chance"}}},
}

var courtReasons = []string{"Best evidence", "Biggest laugh", "Clearest logic"}

type courtArgument struct {
	Player   string `json:"player"`
	Side     string `json:"side"`
	Evidence string `json:"evidence"`
	Framing  string `json:"framing"`
	Custom   string `json:"custom,omitempty"`
}

type courtVote struct {
	Player string `json:"player"`
	Side   string `json:"side"`
	Reason string `json:"reason"`
}

type courtResult struct {
	SideA   int            `json:"side_a"`
	SideB   int            `json:"side_b"`
	Verdict string         `json:"verdict"`
	Votes   []courtVote    `json:"votes"`
	Points  map[string]int `json:"points"`
}

type courtOfNonsense struct {
	players      []string
	members      map[string]bool
	cases        []courtCase
	round        int
	phase, stage string
	scores       map[string]int
	advocates    [2]string
	schedule     [][2]string
	arguments    map[string]courtArgument
	votes        map[string]courtVote
	result       *courtResult
}

func NewCourtOfNonsense(players []string, seed int64) (Engine, error) {
	if len(players) < 3 || len(players) > 8 {
		return nil, errors.New("Court of Nonsense requires 3–8 players")
	}
	c := &courtOfNonsense{players: append([]string(nil), players...), members: map[string]bool{}, scores: map[string]int{}, round: 1}
	for _, p := range players {
		if strings.TrimSpace(p) == "" || c.members[p] {
			return nil, errors.New("Invalid or duplicate player")
		}
		c.members[p] = true
		c.scores[p] = 0
	}
	r := rand.New(rand.NewSource(seed))
	r.Shuffle(len(c.players), func(i, j int) { c.players[i], c.players[j] = c.players[j], c.players[i] })
	// Every participant advocates once before someone receives their second
	// turn. Even 3-player rooms get a single juror each case.
	total := len(players)
	pool := append(append([]courtCase(nil), courtCases...), additionalCourtCases...)
	for _, i := range r.Perm(len(pool))[:total] {
		selected := pool[i] // copy the fixed-size arrays; never mutate the catalogue
		if r.Intn(2) == 1 {
			selected.Sides[0], selected.Sides[1] = selected.Sides[1], selected.Sides[0]
			selected.Evidence[0], selected.Evidence[1] = selected.Evidence[1], selected.Evidence[0]
			selected.Framing[0], selected.Framing[1] = selected.Framing[1], selected.Framing[0]
		}
		for side := 0; side < 2; side++ {
			r.Shuffle(len(selected.Evidence[side]), func(a, b int) {
				selected.Evidence[side][a], selected.Evidence[side][b] = selected.Evidence[side][b], selected.Evidence[side][a]
			})
			r.Shuffle(len(selected.Framing[side]), func(a, b int) {
				selected.Framing[side][a], selected.Framing[side][b] = selected.Framing[side][b], selected.Framing[side][a]
			})
		}
		c.cases = append(c.cases, selected)
	}
	// Distinct opponents: each player appears in two edges of a shuffled
	// cycle. For even rooms, the first and second half each include every
	// player exactly once; reserve only the current role in snapshots.
	c.schedule = makeCourtSchedule(c.players, r)
	c.startCase()
	return c, nil
}

func makeCourtSchedule(players []string, rng *rand.Rand) [][2]string {
	n := len(players)
	edges := make([][2]string, n)
	for i, p := range players {
		edges[i] = [2]string{p, players[(i+1)%n]}
		if rng.Intn(2) == 1 {
			edges[i][0], edges[i][1] = edges[i][1], edges[i][0]
		}
	}
	order := []int{}
	if n%2 == 0 {
		// Shuffle the two disjoint matchings independently, so the second
		// advocacy opportunity is never against the same person.
		first, second := []int{}, []int{}
		for i := 0; i < n; i += 2 {
			first = append(first, i)
			second = append(second, i+1)
		}
		rng.Shuffle(len(first), func(a, b int) { first[a], first[b] = first[b], first[a] })
		rng.Shuffle(len(second), func(a, b int) { second[a], second[b] = second[b], second[a] })
		if rng.Intn(2) == 1 {
			first, second = second, first
		}
		order = append(first, second...)
	} else {
		// Step two around the odd cycle. Consecutive duels do not reuse a
		// player when n>=5. Random start and direction change the sequence.
		current := rng.Intn(n)
		step := 2
		if rng.Intn(2) == 1 {
			step = n - 2
		}
		for i := 0; i < n; i++ {
			order = append(order, current)
			current = (current + step) % n
		}
	}
	result := make([][2]string, n)
	for i, j := range order {
		result[i] = edges[j]
	}
	return result
}
func (c *courtOfNonsense) startCase() {
	c.advocates = c.schedule[c.round-1]
	c.phase, c.stage = "playing", "argument"
	c.arguments = map[string]courtArgument{}
	c.votes = map[string]courtVote{}
	c.result = nil
}

func (c *courtOfNonsense) role(p string) int {
	for i, a := range c.advocates {
		if p == a {
			return i
		}
	}
	return -1
}

// A short optional fictional statement adds creativity without encouraging
// attacks on other players. The client uses React text rendering; never HTML.
func courtClosingLine(raw string, players []string) (string, error) {
	if !utf8.ValidString(raw) || utf8.RuneCountInString(raw) > 100 || len(raw) > 256 {
		return "", errors.New("Keep the fictional closing line under 100 characters")
	}
	for _, r := range raw {
		if !unicode.IsPrint(r) || unicode.Is(unicode.Cf, r) {
			return "", errors.New("Use printable text on one line")
		}
	}
	line := strings.TrimSpace(raw)
	if line == "" {
		return "", nil
	}
	low := cases.Fold().String(norm.NFKC.String(line))
	if strings.Contains(low, "@") || strings.Contains(low, "http:") || strings.Contains(low, "https:") || strings.Contains(low, "www.") {
		return "", errors.New("Keep the closing line fictional; don't mention or link to people")
	}
	words := strings.FieldsFunc(low, func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsNumber(r) })
	// Conservatively reject common direct abuse. This is a small local guard,
	// not a comprehensive moderation classifier.
	blocked := map[string]bool{"idiot": true, "idiots": true, "moron": true, "morons": true, "stupid": true, "loser": true, "losers": true, "ugly": true, "hate": true, "kill": true, "killed": true, "killing": true, "die": true, "suicide": true, "fuck": true, "fucking": true, "shit": true, "bitch": true, "asshole": true, "bastard": true, "rape": true, "slut": true}
	for _, w := range words {
		if blocked[w] {
			return "", errors.New("Keep the closing line playful and fictional")
		}
	}
	// Match complete display names (with punctuation preserved) and words, not
	// substrings such as Ada in Canada. Very short names are only disallowed
	// when the statement consists of that name; @mentions are already rejected.
	for _, player := range players {
		name := cases.Fold().String(norm.NFKC.String(strings.TrimSpace(player)))
		if name == "" {
			continue
		}
		if name == low {
			return "", errors.New("Don't include real player names")
		}
		if utf8.RuneCountInString(name) < 3 {
			continue
		}
		for start := 0; start < len(low); {
			pos := strings.Index(low[start:], name)
			if pos < 0 {
				break
			}
			i := start + pos
			before, after := true, true
			if i > 0 {
				r, _ := utf8.DecodeLastRuneInString(low[:i])
				before = !unicode.IsLetter(r) && !unicode.IsNumber(r)
			}
			if i+len(name) < len(low) {
				r, _ := utf8.DecodeRuneInString(low[i+len(name):])
				after = !unicode.IsLetter(r) && !unicode.IsNumber(r)
			}
			if before && after {
				return "", errors.New("Don't include real player names")
			}
			start = i + len(name)
		}
	}
	return line, nil
}

func (c *courtOfNonsense) Act(player string, a Action) error {
	if !c.members[player] {
		return errors.New("Only seated members can play")
	}
	if c.phase != "playing" {
		return errors.New("Court is closed")
	}
	if c.stage != "argument" && a.Text != "" {
		return errors.New("Only a closing argument can include a custom line")
	}
	curr := c.cases[c.round-1]
	role := c.role(player)
	switch c.stage {
	case "argument":
		if role < 0 || a.Kind != "argue" || a.Choice != "" || len(a.Choices) != 2 || a.Number != 0 {
			return errors.New("Only the advocates may select evidence and framing")
		}
		if _, ok := c.arguments[player]; ok {
			return errors.New("Argument already submitted")
		}
		inList := func(items [3]string, value string) bool {
			for _, v := range items {
				if v == value {
					return true
				}
			}
			return false
		}
		if !inList(curr.Evidence[role], a.Choices[0]) || !inList(curr.Framing[role], a.Choices[1]) {
			return errors.New("Choose the evidence and framing assigned to your side")
		}
		line, err := courtClosingLine(a.Text, c.players)
		if err != nil {
			return err
		}
		c.arguments[player] = courtArgument{Player: player, Side: []string{"A", "B"}[role], Evidence: a.Choices[0], Framing: a.Choices[1], Custom: line}
		return nil
	case "vote":
		if role >= 0 || a.Kind != "vote" || (a.Choice != "A" && a.Choice != "B") || len(a.Choices) != 0 || a.Number < 0 || a.Number >= len(courtReasons) {
			return errors.New("Only jurors may vote with a reason")
		}
		side := 0
		if a.Choice == "B" {
			side = 1
		}
		if _, ok := c.arguments[c.advocates[side]]; !ok {
			return errors.New("Only a submitted argument is eligible for a verdict")
		}
		if _, ok := c.votes[player]; ok {
			return errors.New("Verdict ballot already submitted")
		}
		c.votes[player] = courtVote{player, a.Choice, courtReasons[a.Number]}
		return nil
	}
	return errors.New("Unknown courtroom action")
}

func (c *courtOfNonsense) Ready() bool {
	if c.phase != "playing" {
		return false
	}
	if c.stage == "argument" {
		return len(c.arguments) == 2
	}
	return len(c.votes) == len(c.players)-2
}

func (c *courtOfNonsense) Advance() {
	switch {
	case c.phase == "playing" && c.stage == "argument":
		c.stage = "vote"
	case c.phase == "playing" && c.stage == "vote":
		r := &courtResult{Votes: []courtVote{}, Points: map[string]int{}}
		for _, p := range c.players {
			v, ok := c.votes[p]
			if !ok {
				continue
			}
			if v.Side == "A" {
				r.SideA++
			} else {
				r.SideB++
			}
			r.Votes = append(r.Votes, v)
			r.Points[p] = 60
		}
		total := len(c.players) - 2
		for i, p := range c.advocates {
			if _, ok := c.arguments[p]; !ok {
				continue
			}
			votes := r.SideA
			if i == 1 {
				votes = r.SideB
			}
			r.Points[p] = 20 + 80*votes/total
		}
		for p, points := range r.Points {
			c.scores[p] += points
		}
		switch {
		case r.SideA > r.SideB:
			r.Verdict = "A"
		case r.SideB > r.SideA:
			r.Verdict = "B"
		default:
			r.Verdict = "tie"
		}
		c.result = r
		c.stage, c.phase = "verdict", "reveal"
	case c.phase == "reveal":
		if c.round == len(c.cases) {
			c.phase = "done"
			return
		}
		c.round++
		c.startCase()
	}
}

func (c *courtOfNonsense) Snapshot(viewer string) Snapshot {
	curr := c.cases[c.round-1]
	publicPlayers := append([]string(nil), c.players...)
	sort.Strings(publicPlayers)
	jury := []string{}
	for _, p := range publicPlayers {
		if c.role(p) < 0 {
			if c.phase == "playing" {
				jury = append(jury, fmt.Sprintf("Juror %d", len(jury)+1))
			} else {
				jury = append(jury, p)
			}
		}
	}
	// Opposing counsel is anonymous until the verdict; the viewer sees their
	// own name only. Sorting the public roster hides internal rotation order.
	counsel := [2]string{"Counsel A", "Counsel B"}
	if c.phase != "playing" {
		counsel = c.advocates
	} else if role := c.role(viewer); role >= 0 {
		counsel[role] = viewer
	}
	d := map[string]any{"stage": c.stage, "players": publicPlayers, "jury": jury, "case_title": curr.Title, "brief": curr.Brief, "sides": curr.Sides, "advocates": counsel}
	locked := []string{}
	if c.phase == "playing" {
		count, own := 0, false
		if c.stage == "argument" {
			count = len(c.arguments)
			_, own = c.arguments[viewer]
		} else if c.stage == "vote" {
			count = len(c.votes)
			_, own = c.votes[viewer]
		}
		// The count and each viewer's own lock are enough for the UI, but real
		// names would expose who is counsel or who voted before verdict.
		if own {
			locked = append(locked, viewer)
		}
		for len(locked) < count {
			label := fmt.Sprintf("sealed:%d", len(locked)+1)
			for c.members[label] {
				label += ":"
			}
			locked = append(locked, label)
		}
	}

	role := c.role(viewer)
	if c.members[viewer] {
		if role >= 0 {
			d["role"] = []string{"A", "B"}[role]
			if c.stage == "argument" {
				d["evidence"] = curr.Evidence[role]
				d["framing"] = curr.Framing[role]
				if arg, ok := c.arguments[viewer]; ok {
					d["my_argument"] = arg
				}
			}
		} else {
			d["role"] = "jury"
			if c.stage == "vote" {
				d["reasons"] = append([]string(nil), courtReasons...)
				if v, ok := c.votes[viewer]; ok {
					d["my_vote"] = v
				}
			}
		}
	}
	if c.stage != "argument" {
		args := []courtArgument{}
		for _, p := range c.advocates {
			if a, ok := c.arguments[p]; ok {
				if c.phase == "playing" {
					a.Player = ""
				}
				args = append(args, a)
			}
		}
		d["arguments"] = args
	}
	if c.result != nil {
		d["result"] = *c.result
	}
	score := map[string]int{}
	for p, n := range c.scores {
		score[p] = n
	}
	return Snapshot{Round: c.round, Total: len(c.cases), Phase: c.phase, Title: "Court of Nonsense", Instruction: "Argue for impossible fictional cases with evidence cards. The jury votes for the funniest or cleverest argument.", Scores: score, Locked: locked, Data: d}
}

func (c *courtOfNonsense) Duration() time.Duration {
	if c.phase == "done" {
		return 0
	}
	if c.phase == "reveal" {
		return 12 * time.Second
	}
	if c.stage == "argument" {
		return 55 * time.Second
	}
	if len(c.arguments) == 0 {
		return 3 * time.Second
	}
	return 40 * time.Second
}
