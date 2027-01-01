package party

import (
	"fmt"
	"math/rand"
	"sort"
	"strings"
	"time"
)

const coutureRounds = 3
const coutureBudget = 8

// An allowlisted outfit catalog is both the rendering contract and the complete
// scoring source. Never accept client-provided costs or tag claims.
type coutureItem struct {
	ID    string   `json:"id"`
	Slot  string   `json:"slot"`
	Name  string   `json:"name"`
	Cost  int      `json:"cost"`
	Tags  []string `json:"tags"`
	Color string   `json:"color"`
}

func coutureCatalog() []coutureItem {
	return []coutureItem{
		{"fox", "base", "Pip the fox", 0, []string{}, "#db805d"},
		{"frog", "base", "Mochi the frog", 0, []string{}, "#91ad72"},
		{"raccoon", "base", "Fig the raccoon", 0, []string{}, "#a7a6b9"},
		{"bare", "hat", "No hat", 0, []string{}, "#a6a6a6"},
		{"beret", "hat", "Velvet beret", 2, []string{"elegant", "cozy"}, "#883c68"},
		{"sunhat", "hat", "Petal sunhat", 2, []string{"sunny", "elegant"}, "#f0cb80"},
		{"crown", "hat", "Tiny crown", 3, []string{"royal", "glam"}, "#edc66e"},
		{"antenna", "hat", "Star antennae", 2, []string{"space", "playful"}, "#a7c9e3"},
		{"chef", "hat", "Towering toque", 1, []string{"cozy", "playful"}, "#f7e7ce"},
		{"plain", "wear", "Clean silhouette", 0, []string{}, "#a6a6a6"},
		{"scarf", "wear", "Oversized scarf", 2, []string{"cozy", "adventure"}, "#d95b64"},
		{"cape", "wear", "Midnight cape", 3, []string{"dramatic", "royal"}, "#4b456d"},
		{"floatie", "wear", "Candy floatie", 2, []string{"sunny", "playful"}, "#f7a8bf"},
		{"tux", "wear", "Little tuxedo", 3, []string{"elegant", "glam"}, "#253a4e"},
		{"spacecoat", "wear", "Cosmic jacket", 2, []string{"space", "adventure"}, "#6070be"},
		{"empty", "prop", "Free paws", 0, []string{}, "#a6a6a6"},
		{"bouquet", "prop", "Wildflower bunch", 2, []string{"sunny", "elegant"}, "#e7b1a9"},
		{"wand", "prop", "Starlight wand", 2, []string{"space", "glam"}, "#e4cf6f"},
		{"umbrella", "prop", "Parasol", 2, []string{"cozy", "dramatic"}, "#b76c9b"},
		{"camera", "prop", "Explorer camera", 1, []string{"adventure", "playful"}, "#6b99a0"},
		{"scepter", "prop", "Royal scepter", 2, []string{"royal", "dramatic"}, "#dbba77"},
		{"wave", "pose", "A friendly wave", 0, []string{"sunny", "playful"}, "#f4bd83"},
		{"bow", "pose", "Grand bow", 1, []string{"royal", "elegant"}, "#d7b4df"},
		{"twirl", "pose", "Runway twirl", 1, []string{"glam", "dramatic"}, "#d78fc1"},
		{"point", "pose", "Adventure salute", 1, []string{"adventure", "space"}, "#8bc9c1"},
		{"snuggle", "pose", "Cozy little hop", 0, []string{"cozy"}, "#f1aa89"},
	}
}

type coutureBrief struct {
	Title  string   `json:"title"`
	Prompt string   `json:"prompt"`
	Tags   []string `json:"tags"`
}

func coutureBriefs() []coutureBrief {
	return []coutureBrief{
		{"Beach day, Your Majesty", "You're attending a royal wedding on a very windy beach. Dress the part without spending all your allowance on the crown.", []string{"royal", "sunny", "elegant"}},
		{"A moonlit awards show", "Your critter is the first animal to win a film award on the moon. Make an unforgettable red-carpet entrance.", []string{"space", "glam", "dramatic"}},
		{"The accidental explorer", "The host of a cozy morning show accidentally signed up for an expedition. Pack a look that does both.", []string{"cozy", "adventure", "playful"}},
		{"The secret garden gala", "A mysterious host has invited you to an extravagant garden party. Someone has to steal the spotlight.", []string{"dramatic", "sunny", "glam"}},
		{"First day as palace chef", "You're catering the fanciest breakfast in the kingdom. Be comfortable, regal and a little overdressed.", []string{"cozy", "royal", "elegant"}},
		{"Cosmic holiday", "You're taking a holiday on a tiny planet and may encounter space tourists. Make friends in style.", []string{"space", "sunny", "playful"}},
		{"A very dramatic hike", "The trail is steep, the forecast is uncertain and your best friend is a fashion photographer.", []string{"adventure", "dramatic", "glam"}},
	}
}

var coutureSlots = []string{"base", "hat", "wear", "prop", "pose"}

type coutureLook struct {
	ID    string   `json:"id"`
	Items []string `json:"items"`
	// Author is never filled in a vote-stage projection.
	Author    string   `json:"author,omitempty"`
	Tags      []string `json:"tags,omitempty"`
	Cost      int      `json:"cost,omitempty"`
	Objective int      `json:"objective,omitempty"`
	Votes     int      `json:"votes,omitempty"`
	Points    int      `json:"points,omitempty"`
	Stars     int      `json:"stars,omitempty"`
}

type critterCouture struct {
	players []string
	scores  map[string]int
	catalog []coutureItem
	byID    map[string]coutureItem
	briefs  []coutureBrief
	round   int
	phase   string
	stage   string
	rng     *rand.Rand
	looks   map[string]coutureLook
	order   []string // player keys shuffled at the end of dress, not public
	votes   map[string]string
	results []coutureLook
}

func NewCritterCouture(players []string, seed int64) (Engine, error) {
	if len(players) < 1 || len(players) > 8 {
		return nil, fmt.Errorf("Critter Couture requires 1–8 players")
	}
	g := &critterCouture{players: append([]string(nil), players...), scores: map[string]int{}, catalog: coutureCatalog(), byID: map[string]coutureItem{}, briefs: coutureBriefs(), round: 1, phase: "playing", stage: "dress", rng: rand.New(rand.NewSource(seed)), looks: map[string]coutureLook{}, votes: map[string]string{}}
	for _, p := range g.players {
		if _, ok := g.scores[p]; ok || strings.TrimSpace(p) == "" {
			return nil, fmt.Errorf("invalid player roster")
		}
		g.scores[p] = 0
	}
	for _, item := range g.catalog {
		g.byID[item.ID] = item
	}
	g.rng.Shuffle(len(g.briefs), func(i, j int) { g.briefs[i], g.briefs[j] = g.briefs[j], g.briefs[i] })
	return g, nil
}

func (g *critterCouture) brief() coutureBrief { return g.briefs[g.round-1] }

func (g *critterCouture) verifyLook(choices []string) (coutureLook, error) {
	if len(choices) != len(coutureSlots) {
		return coutureLook{}, fmt.Errorf("choose one option for each of the five wardrobe slots")
	}
	selected := map[string]string{}
	tags := map[string]bool{}
	cost := 0
	for _, id := range choices {
		item, ok := g.byID[id]
		if !ok {
			return coutureLook{}, fmt.Errorf("unknown wardrobe item")
		}
		if selected[item.Slot] != "" {
			return coutureLook{}, fmt.Errorf("duplicate wardrobe slot")
		}
		selected[item.Slot] = id
		cost += item.Cost
		for _, t := range item.Tags {
			tags[t] = true
		}
	}
	if cost > coutureBudget {
		return coutureLook{}, fmt.Errorf("look exceeds the wardrobe budget")
	}
	chosen := make([]string, 0, len(coutureSlots))
	for _, s := range coutureSlots {
		if selected[s] == "" {
			return coutureLook{}, fmt.Errorf("missing wardrobe slot")
		}
		chosen = append(chosen, selected[s])
	}
	hits := []string{}
	for _, t := range g.brief().Tags {
		if tags[t] {
			hits = append(hits, t)
		}
	}
	return coutureLook{Items: chosen, Tags: hits, Cost: cost, Objective: len(hits) * 20}, nil
}

// The private dress phase and anonymous voting phase both use playing, each
// with a separate room round epoch. A separate reveal prevents late votes.
func (g *critterCouture) Act(player string, action Action) error {
	if _, ok := g.scores[player]; !ok {
		return fmt.Errorf("not an active player")
	}
	if g.phase != "playing" {
		return fmt.Errorf("runway is closed")
	}
	if action.Number != 0 || action.Text != "" {
		return fmt.Errorf("invalid runway action")
	}
	switch g.stage {
	case "dress":
		if action.Kind != "wardrobe_lock" || action.Choice != "" {
			return fmt.Errorf("invalid wardrobe action")
		}
		if _, ok := g.looks[player]; ok {
			return fmt.Errorf("your look is already locked")
		}
		look, err := g.verifyLook(action.Choices)
		if err != nil {
			return err
		}
		g.looks[player] = look
	case "vote":
		if action.Kind != "runway_vote" || len(action.Choices) != 0 {
			return fmt.Errorf("invalid runway vote")
		}
		if _, ok := g.votes[player]; ok {
			return fmt.Errorf("your vote is already locked")
		}
		valid := false
		for name, look := range g.looks {
			if look.ID == action.Choice {
				if name == player {
					return fmt.Errorf("you cannot vote for your own look")
				}
				valid = true
			}
		}
		if !valid {
			return fmt.Errorf("unknown runway entry")
		}
		g.votes[player] = action.Choice
	default:
		return fmt.Errorf("runway is closed")
	}
	return nil
}

func (g *critterCouture) eligibleToVote(name string) bool {
	n := len(g.looks)
	if _, own := g.looks[name]; own {
		n--
	}
	return n > 0
}

func (g *critterCouture) Ready() bool {
	if g.phase != "playing" {
		return false
	}
	if g.stage == "dress" {
		return len(g.looks) == len(g.players)
	}
	if g.stage == "vote" {
		for _, p := range g.players {
			if g.eligibleToVote(p) && g.votes[p] == "" {
				return false
			}
		}
		return true
	}
	return false
}

func (g *critterCouture) Duration() time.Duration {
	if g.phase == "playing" {
		if g.stage == "dress" {
			return 75 * time.Second
		}
		return 35 * time.Second
	}
	if g.phase == "reveal" {
		return 14 * time.Second
	}
	return time.Second
}

func (g *critterCouture) Advance() {
	if g.phase == "done" {
		return
	}
	if g.phase == "playing" && g.stage == "dress" {
		g.order = nil
		for _, p := range g.players {
			if _, ok := g.looks[p]; ok {
				g.order = append(g.order, p)
			}
		}
		g.rng.Shuffle(len(g.order), func(i, j int) { g.order[i], g.order[j] = g.order[j], g.order[i] })
		for i, p := range g.order {
			look := g.looks[p]
			look.ID = fmt.Sprintf("look-%d", i+1)
			g.looks[p] = look
		}
		if len(g.players) > 1 && len(g.order) > 0 {
			g.stage = "vote"
			return
		}
		g.finishRound()
		return
	}
	if g.phase == "playing" && g.stage == "vote" {
		g.finishRound()
		return
	}
	if g.phase == "reveal" {
		if g.round >= coutureRounds {
			g.phase = "done"
			g.stage = "results"
			return
		}
		g.round++
		g.phase = "playing"
		g.stage = "dress"
		g.looks = map[string]coutureLook{}
		g.votes = map[string]string{}
		g.order = nil
		g.results = nil
	}
}

func (g *critterCouture) finishRound() {
	g.results = []coutureLook{}
	counts := map[string]int{}
	for _, id := range g.votes {
		counts[id]++
	}
	for _, p := range g.order {
		look := g.looks[p]
		look.Author = p
		look.Votes = counts[look.ID]
		// Audience portion is at most 40, scaled to the number of eligible
		// rivals rather than votes cast (disconnects cannot inflate votes).
		audience := 0
		if len(g.players) > 1 {
			audience = 40 * look.Votes / (len(g.players) - 1)
		}
		look.Points = look.Objective + audience
		if len(g.players) == 1 {
			look.Points = look.Objective * 100 / 60
			look.Stars = len(look.Tags)
		}
		g.scores[p] += look.Points
		g.results = append(g.results, look)
	}
	sort.SliceStable(g.results, func(i, j int) bool { return g.results[i].Points > g.results[j].Points })
	g.phase = "reveal"
	g.stage = "results"
}

func coutureCloneLook(l coutureLook) coutureLook {
	l.Items = append([]string{}, l.Items...)
	l.Tags = append([]string{}, l.Tags...)
	return l
}
func (g *critterCouture) Snapshot(viewer string) Snapshot {
	scores := map[string]int{}
	locked := []string{}
	for _, p := range g.players {
		scores[p] = g.scores[p]
		if g.stage == "dress" {
			if _, ok := g.looks[p]; ok {
				locked = append(locked, p)
			}
		} else if g.stage == "vote" {
			if g.votes[p] != "" || !g.eligibleToVote(p) {
				locked = append(locked, p)
			}
		}
	}
	// Copy exported slices so room projections cannot mutate engine data.
	catalog := make([]coutureItem, len(g.catalog))
	for i, item := range g.catalog {
		catalog[i] = item
		catalog[i].Tags = append([]string{}, item.Tags...)
	}
	brief := g.brief()
	brief.Tags = append([]string{}, brief.Tags...)
	data := map[string]any{"brief": brief, "catalog": catalog, "budget": coutureBudget, "stage": g.stage, "solo": len(g.players) == 1}
	instruction := "Style a critter in five wardrobe slots. Match the brief’s target tags and stay within eight tokens."
	if g.stage == "dress" {
		if look, ok := g.looks[viewer]; ok {
			data["own_look"] = coutureCloneLook(look)
		}
	} else if g.stage == "vote" {
		instruction = "Watch the anonymous runway. Pick your favorite rival look; you cannot vote for yourself."
		looks := make([]coutureLook, 0, len(g.order))
		for _, p := range g.order {
			look := g.looks[p]
			looks = append(looks, coutureLook{ID: look.ID, Items: append([]string{}, look.Items...)})
		}
		data["looks"] = looks
		if look, ok := g.looks[viewer]; ok {
			data["own_id"] = look.ID
		}
		if id := g.votes[viewer]; id != "" {
			data["own_vote"] = id
		}
	} else {
		instruction = "The runway is complete! See the brief matches, audience choices and round scores."
		results := make([]coutureLook, len(g.results))
		for i, l := range g.results {
			results[i] = coutureCloneLook(l)
		}
		data["results"] = results
	}
	return Snapshot{Round: g.round, Total: coutureRounds, Phase: g.phase, Title: "Critter Couture", Instruction: instruction, Scores: scores, Locked: locked, Data: data}
}
