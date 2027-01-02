package party

import (
	"fmt"
	"math/rand"
	"sort"
	"strings"
	"time"
)

const coutureRounds = 3
const coutureBudget = 8 // fallback for older test fixtures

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
		{"beanie", "hat", "Acorn beanie", 1, []string{"cozy", "adventure"}, "#ca774c"},
		{"flowerclip", "hat", "Daisy hair clip", 1, []string{"sunny", "playful"}, "#f2d274"},
		{"visor", "hat", "Orbit visor", 2, []string{"space", "adventure"}, "#7bbcd4"},
		{"beret-mint", "hat", "Mint café beret", 2, []string{"cozy", "sunny"}, "#73b7a1"},
		{"beret-gold", "hat", "Gold gala beret", 3, []string{"glam", "elegant"}, "#d3a856"},
		{"sunhat-rose", "hat", "Rose picnic hat", 2, []string{"sunny", "playful"}, "#d88ca6"},
		{"crown-ice", "hat", "Frosted crystal crown", 3, []string{"royal", "cozy"}, "#9dc8d8"},

		{"plain", "wear", "Clean silhouette", 0, []string{}, "#a6a6a6"},
		{"scarf", "wear", "Oversized scarf", 2, []string{"cozy", "adventure"}, "#d95b64"},
		{"cape", "wear", "Midnight cape", 3, []string{"dramatic", "royal"}, "#4b456d"},
		{"floatie", "wear", "Candy floatie", 2, []string{"sunny", "playful"}, "#f7a8bf"},
		{"tux", "wear", "Little tuxedo", 3, []string{"elegant", "glam"}, "#253a4e"},
		{"spacecoat", "wear", "Cosmic jacket", 2, []string{"space", "adventure"}, "#6070be"},
		{"apron", "wear", "Baker’s pocket apron", 1, []string{"cozy", "playful"}, "#be7a61"},
		{"vest", "wear", "Explorer utility vest", 2, []string{"adventure", "elegant"}, "#7f9879"},
		{"hoodie", "wear", "Stargazer hoodie", 2, []string{"cozy", "space"}, "#8669b0"},
		{"scarf-mint", "wear", "Fresh mint scarf", 2, []string{"sunny", "cozy"}, "#73b7a1"},
		{"cape-rose", "wear", "Rose theater cape", 3, []string{"dramatic", "glam"}, "#d88ca6"},
		{"tux-gold", "wear", "Marigold party suit", 3, []string{"royal", "sunny"}, "#d3a856"},
		{"spacecoat-ice", "wear", "Frosted orbit suit", 2, []string{"space", "elegant"}, "#9dc8d8"},

		{"empty", "prop", "Free paws", 0, []string{}, "#a6a6a6"},
		{"bouquet", "prop", "Wildflower bunch", 2, []string{"sunny", "elegant"}, "#e7b1a9"},
		{"wand", "prop", "Starlight wand", 2, []string{"space", "glam"}, "#e4cf6f"},
		{"umbrella", "prop", "Parasol", 2, []string{"cozy", "dramatic"}, "#b76c9b"},
		{"camera", "prop", "Explorer camera", 1, []string{"adventure", "playful"}, "#6b99a0"},
		{"scepter", "prop", "Royal scepter", 2, []string{"royal", "dramatic"}, "#dbba77"},
		{"book", "prop", "Pocket storybook", 1, []string{"cozy", "adventure"}, "#a66c83"},
		{"tea", "prop", "Petal teacup", 1, []string{"cozy", "elegant"}, "#d6a8bd"},
		{"lantern", "prop", "Glow lantern", 2, []string{"dramatic", "adventure"}, "#e7ad60"},
		{"bouquet-ice", "prop", "Moonflower bouquet", 2, []string{"space", "elegant"}, "#9dc8d8"},
		{"umbrella-mint", "prop", "Mint garden parasol", 2, []string{"sunny", "elegant"}, "#73b7a1"},
		{"wand-rose", "prop", "Rose fireworks wand", 2, []string{"glam", "playful"}, "#d88ca6"},

		{"wave", "pose", "A friendly wave", 0, []string{"sunny", "playful"}, "#f4bd83"},
		{"bow", "pose", "Grand bow", 1, []string{"royal", "elegant"}, "#d7b4df"},
		{"twirl", "pose", "Runway twirl", 1, []string{"glam", "dramatic"}, "#d78fc1"},
		{"point", "pose", "Adventure salute", 1, []string{"adventure", "space"}, "#8bc9c1"},
		{"snuggle", "pose", "Cozy little hop", 0, []string{"cozy"}, "#f1aa89"},
		{"present", "pose", "Ta-da presentation", 1, []string{"elegant", "playful"}, "#bd9ac5"},
		{"sway", "pose", "Moonwalk sway", 1, []string{"space", "dramatic"}, "#8abccf"},
		{"cheer", "pose", "Celebration jump", 0, []string{"sunny", "glam"}, "#e5a56e"},
	}
}

type coutureBrief struct {
	Title  string   `json:"title"`
	Prompt string   `json:"prompt"`
	Tags   []string `json:"tags"`
	Budget int      `json:"budget"`
	// A signature tag can only be satisfied by the named wardrobe slot. It
	// is visible to all stylists and deliberately changes the best outfit.
	SignatureTag  string `json:"signature_tag"`
	SignatureSlot string `json:"signature_slot"`
}

func coutureBriefs() []coutureBrief {
	brief := func(title, prompt string, budget int, slot, tag, a, b string) coutureBrief {
		return coutureBrief{Title: title, Prompt: prompt, Tags: []string{tag, a, b}, Budget: budget, SignatureTag: tag, SignatureSlot: slot}
	}
	return []coutureBrief{
		brief("Beach day, Your Majesty", "A royal wedding is happening on a windy beach. Dress for the occasion without losing your hat.", 6, "hat", "royal", "sunny", "elegant"),
		brief("A moonlit awards show", "You're accepting the first film award on the moon. Give the cameras a truly cosmic entrance.", 7, "wear", "space", "glam", "dramatic"),
		brief("The accidental explorer", "A cozy morning-show host accidentally signed up for an expedition. Pack a look that does both.", 6, "prop", "adventure", "cozy", "playful"),
		brief("The secret garden gala", "A mysterious garden party deserves a dramatic silhouette. The host insists on a little sunshine.", 8, "wear", "dramatic", "sunny", "glam"),
		brief("First day as palace chef", "You're catering breakfast in the fanciest palace in the kingdom. Serve something comfortable and regal.", 6, "hat", "cozy", "royal", "elegant"),
		brief("Cosmic holiday", "You're on holiday on a tiny planet. Find a little souvenir and make friends with the other space tourists.", 7, "prop", "space", "sunny", "playful"),
		brief("A very dramatic hike", "The trail is steep, the forecast uncertain, and your hiking partner is a fashion photographer.", 8, "prop", "dramatic", "adventure", "glam"),
		brief("The library's midnight DJ", "The library opens after hours for a quiet disco. Look comfortable enough to read and ready to dance.", 6, "wear", "cozy", "glam", "space"),
		brief("Tea at the observatory", "An astronomer invited you to afternoon tea beneath the telescope. Bring something worthy of the stars.", 7, "prop", "elegant", "space", "cozy"),
		brief("The seaside detective", "You're solving a missing seashell mystery on the boardwalk. Look adventurous, cheerful and a little mysterious.", 6, "hat", "adventure", "sunny", "dramatic"),
		brief("Frost festival monarch", "A snow sculptor accidentally made you king of the winter festival. Your crown should look at home in the cold.", 8, "hat", "royal", "cozy", "dramatic"),
		brief("First contact fashion week", "A visiting space delegation thinks Earth fashion is made of party favors. Prove them delightfully wrong.", 7, "pose", "space", "glam", "playful"),
		brief("The runaway picnic", "Your picnic basket rolled downhill into a flower festival. Rescue it in something that looks intentional.", 6, "prop", "sunny", "playful", "adventure"),
		brief("Silent cinema premiere", "You're starring in a silent comedy. Your face and pose must communicate the whole story.", 7, "pose", "playful", "dramatic", "elegant"),
		brief("The garden's new mayor", "A tiny garden town just elected you mayor. Look welcoming enough for a sunny ribbon-cutting ceremony.", 7, "wear", "royal", "sunny", "elegant"),
		brief("Cloud café regular", "The café floats above the clouds and the dress code is comfortable but cosmic. Your little accessory sells the story.", 6, "prop", "cozy", "space", "elegant"),
		brief("Grand parade marshal", "The parade starts in five minutes, and the confetti cannons are ready. Lead it with a memorable pose.", 8, "pose", "glam", "royal", "sunny"),
		brief("Stormy train conductor", "You're greeting passengers on a rainy scenic train ride. Keep cozy and make a dramatic entrance.", 6, "prop", "dramatic", "cozy", "adventure"),
		brief("The balloon explorer", "An outdoor adventure show is taking you far above the clouds. Your headwear must be ready for the journey.", 7, "hat", "adventure", "space", "playful"),
		brief("The pastry planet pop-up", "A pastry stall opens on an asteroid this morning. Bring the cozy bakery vibe to the cosmic crowd.", 6, "wear", "cozy", "space", "playful"),
		brief("The riverboat magician", "You booked a magic act on a beautiful riverboat. Make an elegant and dramatic show with an unusual wand or prop.", 8, "prop", "glam", "dramatic", "elegant"),
		brief("A bouquet for the moon", "Deliver a bouquet to the lunar greenhouse. Be prepared for sunshine, airlocks and a little ceremony.", 7, "prop", "space", "sunny", "royal"),
		brief("A tiny museum opening", "A museum of miniature furniture has asked you to cut the ribbon. Dress elegantly but leave room for adventure.", 6, "wear", "elegant", "adventure", "royal"),
		brief("Café in the rose garden", "A garden café is hosting its first poetry reading. Your look should feel inviting, cozy and sunny.", 6, "hat", "sunny", "cozy", "elegant"),
		brief("The starboard captain", "You've been appointed captain of a floating observatory. Look like the sort of adventurer everyone would follow.", 8, "wear", "adventure", "space", "royal"),
		brief("Festival of umbrellas", "The rain parade is all about unusual accessories. Bring an expressive prop and a sunny attitude despite the drizzle.", 7, "prop", "dramatic", "sunny", "playful"),
		brief("The beekeeper's ball", "A grand honey festival asks every guest to dance. Your outfit needs an elegant silhouette and a joyful accent.", 7, "wear", "elegant", "sunny", "playful"),
		brief("A hat for the stars", "A telescope shop holds a fashion challenge: the hat needs to look like it belongs among the constellations.", 6, "hat", "space", "glam", "cozy"),
		brief("Underwater orchestra", "You're conducting a concert in a bubble dome. Find a playful prop and look ready for a glamorous finale.", 8, "prop", "playful", "glam", "sunny"),
		brief("Tiny lighthouse keeper", "The lighthouse needs a friendly keeper who can also attend the village gala. Make practical look polished.", 6, "prop", "adventure", "cozy", "elegant"),
		brief("Midnight picnic invitation", "A friend planned a secret picnic under the stars. Your pose needs a touch of mystery.", 7, "pose", "dramatic", "space", "cozy"),
		brief("The bookshop ribbon", "A new bookshop opens downtown. Dress the friendly host for a ceremonial ribbon-cutting.", 6, "pose", "elegant", "cozy", "royal"),
		brief("Dancing through Saturn", "A dance competition circles Saturn's rings. Come ready to make an entrance with a little cosmic flair.", 8, "pose", "space", "glam", "playful"),
		brief("The mountain fashion press", "You've been asked to lead a mountain expedition and then pose for the outdoor magazine cover.", 7, "wear", "adventure", "dramatic", "glam"),
		brief("The crystal ballroom", "The ballroom is made of glittering ice. Your outfit must make an elegant silhouette in the chill.", 7, "wear", "elegant", "cozy", "glam"),
		brief("The grand theatre usher", "Tonight's theatrical premiere is unusually whimsical. A signature accessory helps guests spot you in the crowd.", 6, "hat", "playful", "elegant", "dramatic"),
		brief("Morning at the planet market", "The interplanetary market sells fruit shaped like moons. Dress for a cheerful shopping expedition.", 6, "wear", "space", "sunny", "adventure"),
		brief("Royal costume rehearsal", "The palace has asked you to rehearse a funny scene. You need a regal prop but a delightfully playful pose.", 7, "prop", "royal", "playful", "dramatic"),
		brief("The winter sunrise show", "A sunrise broadcast from the snowy hills needs a cozy outfit and a star-worthy entrance.", 6, "wear", "cozy", "sunny", "glam"),
		brief("The traveling storyteller", "You have an audience waiting beside the campfire. Your prop needs to tell the story before you speak.", 7, "prop", "cozy", "dramatic", "adventure"),
		brief("A royal rocket launch", "The tiny kingdom's first rocket is launching. Your hat must be suitable for a royal guest with a cosmic mission.", 8, "hat", "royal", "space", "adventure"),
		brief("The garden puppet troupe", "An amateur puppet troupe invites you to its sunny outdoor performance. Your pose is part of the comedy.", 6, "pose", "playful", "sunny", "dramatic"),
		brief("Sunset on the glass bridge", "A sunset photo shoot takes place on a glass bridge. Choose a glamorous outfit and an adventurous accessory.", 7, "wear", "glam", "sunny", "adventure"),
		brief("The stargazer's royal dinner", "An astronomer dines with royalty for the first time. Make headwear the star without forgetting elegance.", 8, "hat", "space", "royal", "elegant"),
		brief("A lantern-lit tea festival", "At a twilight tea festival, your welcome needs a dramatic prop. Make the rest of your look warm and inviting.", 6, "prop", "dramatic", "cozy", "elegant"),
		brief("A gala for the new moon", "The new moon hosts a gala and your final pose must carry the drama. Dress with a bright mix of elegance and cosmic flair.", 8, "pose", "dramatic", "space", "elegant"),
		brief("Midsummer garden crown", "A midsummer flower garden chooses a new monarch. Pick a headpiece fit for the role and keep the rest lighthearted.", 7, "hat", "royal", "sunny", "playful"),
		brief("The raincloud's birthday", "A tiny raincloud celebrates its birthday beside your cozy café. Bring a playful outfit and a little moonlight.", 6, "wear", "playful", "cozy", "space"),
	}
}

func (b coutureBrief) budget() int {
	if b.Budget < 1 {
		return coutureBudget
	}
	return b.Budget
}

var coutureSlots = []string{"base", "hat", "wear", "prop", "pose"}

// A duel has two visible judges' challenges instead of a forced mutual vote.
// Curated accents have multiple attainable combinations under the real budget.
// Keep this catalog explicit so it can be tested exhaustively and remains cheap to deal.
type coutureAccent struct {
	Slot string `json:"slot"`
	Tag  string `json:"tag"`
}

var coutureDuelAccents = map[string][2]coutureAccent{
	"Beach day, Your Majesty":      {{"pose", "glam"}, {"pose", "playful"}},
	"A moonlit awards show":        {{"hat", "cozy"}, {"hat", "playful"}},
	"The accidental explorer":      {{"pose", "sunny"}, {"hat", "sunny"}},
	"The secret garden gala":       {{"hat", "playful"}, {"prop", "elegant"}},
	"First day as palace chef":     {{"prop", "adventure"}, {"wear", "playful"}},
	"Cosmic holiday":               {{"wear", "cozy"}, {"hat", "cozy"}},
	"A very dramatic hike":         {{"pose", "sunny"}, {"hat", "cozy"}},
	"The library's midnight DJ":    {{"pose", "sunny"}, {"hat", "playful"}},
	"Tea at the observatory":       {{"hat", "playful"}, {"hat", "sunny"}},
	"The seaside detective":        {{"pose", "glam"}, {"wear", "cozy"}},
	"Frost festival monarch":       {{"pose", "glam"}, {"prop", "adventure"}},
	"First contact fashion week":   {{"hat", "cozy"}, {"wear", "cozy"}},
	"The runaway picnic":           {{"hat", "cozy"}, {"wear", "cozy"}},
	"Silent cinema premiere":       {{"hat", "cozy"}, {"prop", "cozy"}},
	"The garden's new mayor":       {{"prop", "cozy"}, {"hat", "cozy"}},
	"Cloud café regular":           {{"hat", "playful"}, {"pose", "sunny"}},
	"Grand parade marshal":         {{"hat", "cozy"}, {"prop", "dramatic"}},
	"Stormy train conductor":       {{"pose", "sunny"}, {"hat", "playful"}},
	"The balloon explorer":         {{"wear", "cozy"}, {"pose", "sunny"}},
	"The pastry planet pop-up":     {{"pose", "sunny"}, {"prop", "adventure"}},
	"The riverboat magician":       {{"hat", "cozy"}, {"hat", "sunny"}},
	"A bouquet for the moon":       {{"hat", "playful"}, {"pose", "elegant"}},
	"A tiny museum opening":        {{"hat", "cozy"}, {"prop", "dramatic"}},
	"Café in the rose garden":      {{"pose", "playful"}, {"wear", "playful"}},
	"The starboard captain":        {{"pose", "elegant"}, {"prop", "dramatic"}},
	"Festival of umbrellas":        {{"wear", "cozy"}, {"hat", "cozy"}},
	"The beekeeper's ball":         {{"prop", "adventure"}, {"hat", "cozy"}},
	"A hat for the stars":          {{"pose", "sunny"}, {"wear", "playful"}},
	"Underwater orchestra":         {{"hat", "cozy"}, {"wear", "cozy"}},
	"Tiny lighthouse keeper":       {{"pose", "playful"}, {"hat", "playful"}},
	"Midnight picnic invitation":   {{"hat", "playful"}, {"prop", "elegant"}},
	"The bookshop ribbon":          {{"hat", "playful"}, {"prop", "adventure"}},
	"Dancing through Saturn":       {{"hat", "sunny"}, {"wear", "cozy"}},
	"The mountain fashion press":   {{"hat", "cozy"}, {"hat", "playful"}},
	"The crystal ballroom":         {{"pose", "sunny"}, {"hat", "playful"}},
	"The grand theatre usher":      {{"prop", "cozy"}, {"pose", "glam"}},
	"Morning at the planet market": {{"hat", "playful"}, {"hat", "cozy"}},
	"Royal costume rehearsal":      {{"wear", "cozy"}, {"pose", "sunny"}},
	"The winter sunrise show":      {{"hat", "playful"}, {"prop", "elegant"}},
	"The traveling storyteller":    {{"pose", "space"}, {"pose", "glam"}},
	"A royal rocket launch":        {{"prop", "cozy"}, {"wear", "cozy"}},
	"The garden puppet troupe":     {{"hat", "cozy"}, {"prop", "adventure"}},
	"Sunset on the glass bridge":   {{"hat", "cozy"}, {"hat", "playful"}},
	"The stargazer's royal dinner": {{"wear", "cozy"}, {"prop", "cozy"}},
	"A lantern-lit tea festival":   {{"pose", "playful"}, {"pose", "sunny"}},
	"A gala for the new moon":      {{"hat", "cozy"}, {"hat", "sunny"}},
	"Midsummer garden crown":       {{"wear", "cozy"}, {"prop", "adventure"}},
	"The raincloud's birthday":     {{"prop", "elegant"}, {"hat", "adventure"}},
}

type coutureLook struct {
	ID    string   `json:"id"`
	Items []string `json:"items"`
	// Author is never filled in a vote-stage projection.
	Author       string   `json:"author,omitempty"`
	Tags         []string `json:"tags,omitempty"`
	Cost         int      `json:"cost,omitempty"`
	Objective    int      `json:"objective,omitempty"`
	Votes        int      `json:"votes,omitempty"`
	Points       int      `json:"points,omitempty"`
	Stars        int      `json:"stars,omitempty"`
	AccentBonus  int      `json:"accent_bonus,omitempty"`
	EconomyBonus int      `json:"economy_bonus,omitempty"`
}

type critterCouture struct {
	players    []string
	scores     map[string]int
	catalog    []coutureItem
	byID       map[string]coutureItem
	briefs     []coutureBrief
	accents    []coutureAccent
	round      int
	phase      string
	stage      string
	rng        *rand.Rand
	looks      map[string]coutureLook
	order      []string // player keys shuffled at the end of dress, not public
	votes      map[string]string
	results    []coutureLook
	judgesOnly bool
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
	// Deal one tight, one standard, one roomy budget, each with a different
	// signature slot. Backtracking over a tiny curated deck guarantees that
	// all three rounds require meaningfully different wardrobe decisions.
	deck := g.briefs
	var chosen []coutureBrief
	var deal func(int, map[int]bool, map[string]bool) bool
	deal = func(index int, budgets map[int]bool, slots map[string]bool) bool {
		if len(chosen) == coutureRounds {
			return true
		}
		for i := index; i < len(deck); i++ {
			b := deck[i]
			if budgets[b.budget()] || slots[b.SignatureSlot] {
				continue
			}
			budgets[b.budget()] = true
			slots[b.SignatureSlot] = true
			chosen = append(chosen, b)
			if deal(i+1, budgets, slots) {
				return true
			}
			chosen = chosen[:len(chosen)-1]
			delete(budgets, b.budget())
			delete(slots, b.SignatureSlot)
		}
		return false
	}
	if !deal(0, map[int]bool{}, map[string]bool{}) {
		return nil, fmt.Errorf("invalid Couture brief deck")
	}
	g.briefs = chosen
	if len(players) == 2 {
		for _, b := range chosen {
			candidates, ok := coutureDuelAccents[b.Title]
			if !ok {
				return nil, fmt.Errorf("invalid Couture duel brief")
			}
			g.accents = append(g.accents, candidates[g.rng.Intn(len(candidates))])
		}
	}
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
	if cost > g.brief().budget() {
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
		matched := tags[t]
		if t == g.brief().SignatureTag && g.brief().SignatureSlot != "" {
			matched = false
			for _, tag := range g.byID[selected[g.brief().SignatureSlot]].Tags {
				if tag == t {
					matched = true
					break
				}
			}
		}
		if matched {
			hits = append(hits, t)
		}
	}
	look := coutureLook{Items: chosen, Tags: hits, Cost: cost, Objective: len(hits) * 20}
	if len(g.players) == 2 {
		accent := g.accents[g.round-1]
		for _, tag := range g.byID[selected[accent.Slot]].Tags {
			if tag == accent.Tag {
				look.AccentBonus = 20
				break
			}
		}
		// Reward clever use of the allowance, but not free/empty wardrobes.
		if len(hits) >= 2 && cost <= g.brief().budget()-1 {
			look.EconomyBonus = 20
		}
	}
	return look, nil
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
		// Fewer than three entries cannot give every competing stylist two rival
		// choices. Skip a forced or empty vote rather than reward abstention.
		if len(g.players) > 2 && len(g.order) < 3 {
			g.judgesOnly = true
		}
		if len(g.players) > 2 && len(g.order) >= 3 {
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
		g.judgesOnly = false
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
		if len(g.players) == 2 {
			look.Points = look.Objective + look.AccentBonus + look.EconomyBonus
		}
		if len(g.players) == 1 || g.judgesOnly {
			look.Points = look.Objective * 100 / 60
			if len(g.players) == 1 {
				look.Stars = len(look.Tags)
			}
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
	data := map[string]any{"brief": brief, "catalog": catalog, "budget": brief.budget(), "stage": g.stage, "solo": len(g.players) == 1}
	instruction := fmt.Sprintf("Style a critter in five wardrobe slots. Match all three tags, including the signature slot, within %d tokens.", brief.budget())
	if len(g.players) == 2 {
		data["duel"] = true
		data["duel_accent"] = g.accents[g.round-1]
		instruction += " In the two-player duel, earn bonus points for the judge’s accent and leave one token unspent while matching two or more brief tags."
	}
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
		if g.judgesOnly {
			data["judges_only"] = true
			instruction = "Fewer than three looks arrived. The studio judges scored submitted looks on their brief matches instead of holding a forced audience vote."
		}
		if len(g.players) == 2 {
			instruction = "The double act is complete! Compare brief matches, the judge’s accent and token savings."
		}
		results := make([]coutureLook, len(g.results))
		for i, l := range g.results {
			results[i] = coutureCloneLook(l)
		}
		data["results"] = results
	}
	return Snapshot{Round: g.round, Total: coutureRounds, Phase: g.phase, Title: "Critter Couture", Instruction: instruction, Scores: scores, Locked: locked, Data: data}
}
