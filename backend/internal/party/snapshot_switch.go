package party

import (
	"errors"
	"math/rand"
	"strings"
	"time"
)

const snapshotRounds = 4
const snapshotChangeCount = 2

type snapshotProp struct {
	ID      string `json:"id"`
	Label   string `json:"label"`
	Variant int    `json:"variant"`
}

type snapshotScene struct {
	ID, Name string
	Props    []snapshotProp
}

func snapshotsScenes() []snapshotScene {
	makeScene := func(id, name string, names [][2]string) snapshotScene {
		s := snapshotScene{ID: id, Name: name}
		for _, p := range names {
			s.Props = append(s.Props, snapshotProp{ID: p[0], Label: p[1]})
		}
		return s
	}
	return []snapshotScene{
		makeScene("observatory", "Starlight Observatory", [][2]string{
			{"moon", "Moon"}, {"telescope", "Telescope"}, {"globe", "Planet model"}, {"books", "Books"},
			{"thermos", "Flask"}, {"star", "Star chart"}, {"chest", "Specimen box"}, {"clock", "Clock"},
		}),
		makeScene("market", "Moonrise Market", [][2]string{
			{"lantern", "Lantern"}, {"fruit", "Fruit basket"}, {"flowers", "Flowers"}, {"bird", "Bird"},
			{"jug", "Water jug"}, {"rug", "Rug"}, {"packages", "Parcels"}, {"sign", "Market sign"},
		}),
		makeScene("greenhouse", "Moss & Fern Greenhouse", [][2]string{
			{"plant", "Tall plant"}, {"cactus", "Cactus"}, {"watering", "Watering can"}, {"butterfly", "Butterfly"},
			{"boots", "Gardening boots"}, {"mushrooms", "Mushrooms"}, {"pots", "Flowerpots"}, {"tools", "Tool kit"},
		}),
		makeScene("workshop", "Saltwind Workshop", [][2]string{
			{"ship", "Model ship"}, {"compass", "Compass"}, {"buoys", "Buoys"}, {"fish", "Fish plaque"},
			{"rope", "Rope coil"}, {"bottle", "Message bottle"}, {"anchor", "Anchor"}, {"flag", "Flag"},
		}),
		makeScene("library", "Lanternwick Library", [][2]string{
			{"books", "Books"}, {"clock", "Clock"}, {"scroll", "Scroll"}, {"inkwell", "Inkwell"},
			{"quill", "Quill"}, {"bookend", "Bookend"}, {"magnifier", "Magnifying glass"}, {"bookmark", "Bookmark"},
		}),
		makeScene("bakery", "Honeycrust Bakery", [][2]string{
			{"fruit", "Fruit basket"}, {"jug", "Water jug"}, {"bread", "Bread"}, {"cake", "Cake"},
			{"rollingpin", "Rolling pin"}, {"cookiejar", "Cookie jar"}, {"whisk", "Whisk"}, {"cup", "Cup"},
		}),
		makeScene("musicroom", "Bluebell Music Studio", [][2]string{
			{"clock", "Clock"}, {"chest", "Storage chest"}, {"guitar", "Guitar"}, {"trumpet", "Trumpet"},
			{"drum", "Drum"}, {"metronome", "Metronome"}, {"maracas", "Shakers"}, {"record", "Record"},
		}),
		makeScene("campground", "Pineglow Camp Supply", [][2]string{
			{"lantern", "Lantern"}, {"boots", "Hiking boots"}, {"backpack", "Backpack"}, {"tent", "Model tent"},
			{"campmug", "Camp mug"}, {"binoculars", "Binoculars"}, {"flashlight", "Flashlight"}, {"sleepingbag", "Sleeping bag"},
		}),
	}
}

type snapshotPin struct {
	Player string `json:"player"`
	Object string `json:"object"`
}

type snapshotResult struct {
	Player  string   `json:"player"`
	Choices []string `json:"choices"`
	Hits    int      `json:"hits"`
	Points  int      `json:"points"`
}

type snapshotSwitch struct {
	players []string
	members map[string]bool
	rng     *rand.Rand
	scenes  []snapshotScene
	round   int
	phase   string
	stage   string
	before  []snapshotProp
	after   []snapshotProp
	changed map[string]bool
	ready   map[string]bool
	guesses map[string][]string
	pins    map[string]string
	scores  map[string]int
	results []snapshotResult
}

func NewSnapshotSwitch(players []string, seed int64) (Engine, error) {
	if len(players) < 2 || len(players) > 8 {
		return nil, errors.New("Snapshot Switch supports 2–8 players")
	}
	s := &snapshotSwitch{
		players: append([]string(nil), players...), members: map[string]bool{},
		rng: rand.New(rand.NewSource(seed)), scenes: snapshotsScenes(), round: 1, scores: map[string]int{},
	}
	for _, p := range players {
		if strings.TrimSpace(p) == "" || s.members[p] {
			return nil, errors.New("Invalid or duplicate player")
		}
		s.members[p], s.scores[p] = true, 0
	}
	s.rng.Shuffle(len(s.scenes), func(i, j int) { s.scenes[i], s.scenes[j] = s.scenes[j], s.scenes[i] })
	s.beginRound()
	return s, nil
}

func (s *snapshotSwitch) beginRound() {
	s.phase, s.stage = "playing", "observe"
	s.ready, s.guesses, s.pins, s.changed = map[string]bool{}, map[string][]string{}, map[string]string{}, map[string]bool{}
	s.results = nil
	props := s.scenes[s.round-1].Props
	s.before = append([]snapshotProp(nil), props...)
	// The authored shelves provide eight equally usable positions. Shuffle
	// the prop placement for each case, then photograph it. The second photo
	// always preserves that exact placement: only two prop variants change,
	// so a rearranged layout can never become an ambiguous "third answer".
	s.rng.Shuffle(len(s.before), func(i, j int) { s.before[i], s.before[j] = s.before[j], s.before[i] })
	for i := range s.before {
		s.before[i].Variant = s.rng.Intn(3)
	}
	s.after = append([]snapshotProp(nil), s.before...)
	// Choose exactly two distinct prop positions, changing to one of the two
	// alternative variants. All dimensions/style positions stay stable.
	for _, i := range s.rng.Perm(len(props))[:snapshotChangeCount] {
		s.after[i].Variant = (s.before[i].Variant + 1 + s.rng.Intn(2)) % 3
		s.changed[s.after[i].ID] = true
	}
}

func (s *snapshotSwitch) validObject(id string) bool {
	for _, prop := range s.after {
		if prop.ID == id {
			return true
		}
	}
	return false
}

func (s *snapshotSwitch) Act(player string, a Action) error {
	if !s.members[player] || s.phase != "playing" {
		return errors.New("This snapshot phase is closed")
	}
	if a.Number != 0 || a.Text != "" {
		return errors.New("Unknown snapshot action")
	}
	switch s.stage {
	case "observe":
		if a.Kind != "ready" || a.Choice != "" || len(a.Choices) != 0 || s.ready[player] {
			return errors.New("Study the scene, then mark yourself ready once")
		}
		s.ready[player] = true
	case "find":
		if _, locked := s.guesses[player]; locked {
			return errors.New("Your observations are already locked")
		}
		if a.Kind == "pin" {
			if len(a.Choices) != 0 || !s.validObject(a.Choice) || s.pins[player] != "" {
				return errors.New("Pin one object to share a clue")
			}
			s.pins[player] = a.Choice
			return nil
		}
		if a.Kind != "lock" || a.Choice != "" || len(a.Choices) != snapshotChangeCount ||
			a.Choices[0] == a.Choices[1] || !s.validObject(a.Choices[0]) || !s.validObject(a.Choices[1]) {
			return errors.New("Select two different objects before locking")
		}
		s.guesses[player] = append([]string(nil), a.Choices...)
	default:
		return errors.New("Unknown snapshot stage")
	}
	return nil
}

func (s *snapshotSwitch) Ready() bool {
	if s.phase != "playing" {
		return false
	}
	if s.stage == "observe" {
		return len(s.ready) == len(s.players)
	}
	return s.stage == "find" && len(s.guesses) == len(s.players)
}

func (s *snapshotSwitch) Duration() time.Duration {
	switch s.stage {
	case "observe":
		return 18 * time.Second
	case "find":
		return 45 * time.Second
	case "reveal":
		return 14 * time.Second
	default:
		return time.Second
	}
}

func (s *snapshotSwitch) Advance() {
	if s.phase == "done" {
		return
	}
	if s.phase == "reveal" {
		if s.round >= snapshotRounds {
			s.phase = "done"
		} else {
			s.round++
			s.beginRound()
		}
		return
	}
	if s.stage == "observe" {
		s.stage = "find"
		s.ready = map[string]bool{}
		return
	}
	if s.stage == "find" {
		s.results = make([]snapshotResult, 0, len(s.players))
		for _, p := range s.players {
			choices := append([]string(nil), s.guesses[p]...)
			hits := 0
			for _, object := range choices {
				if s.changed[object] {
					hits++
				}
			}
			points := 50 * hits
			if hits == snapshotChangeCount {
				points += 20
			}
			s.scores[p] += points
			s.results = append(s.results, snapshotResult{Player: p, Choices: choices, Hits: hits, Points: points})
		}
		s.phase, s.stage = "reveal", "reveal"
	}
}

func (s *snapshotSwitch) Snapshot(viewer string) Snapshot {
	scores, locked := map[string]int{}, []string{}
	for _, p := range s.players {
		scores[p] = s.scores[p]
		if s.stage == "observe" && s.ready[p] {
			locked = append(locked, p)
		}
		if s.stage == "find" {
			if _, ok := s.guesses[p]; ok {
				locked = append(locked, p)
			}
		}
	}
	scene := s.scenes[s.round-1]
	data := map[string]any{
		"stage": s.stage, "scene": scene.ID, "scene_name": scene.Name, "change_count": snapshotChangeCount,
	}
	title, instruction := "Study the snapshot", "Remember the eight objects. When everyone is ready, the scene will change."
	switch s.stage {
	case "observe":
		data["objects"] = append([]snapshotProp(nil), s.before...)
	case "find":
		title, instruction = "What changed?", "Two objects changed. Compare with your memory, share a clue, and lock your observations."
		data["objects"] = append([]snapshotProp(nil), s.after...)
		// The pin is an intentional, public clue. Choices, before variants
		// and correct objects are never sent during this stage.
		pins := []snapshotPin{}
		for _, p := range s.players {
			if pin := s.pins[p]; pin != "" {
				pins = append(pins, snapshotPin{Player: p, Object: pin})
			}
		}
		data["pins"] = pins
		if s.members[viewer] {
			data["own_choices"] = append([]string(nil), s.guesses[viewer]...)
			data["own_pin"] = s.pins[viewer]
		}
	case "reveal":
		title, instruction = "The two changes revealed", "Flip between both pictures and see what everyone noticed."
		data["objects"] = append([]snapshotProp(nil), s.after...)
		data["before"] = append([]snapshotProp(nil), s.before...)
		changed := []string{}
		for _, prop := range s.after {
			if s.changed[prop.ID] {
				changed = append(changed, prop.ID)
			}
		}
		data["changed"] = changed
		results := make([]snapshotResult, len(s.results))
		copy(results, s.results)
		for i := range results {
			results[i].Choices = append([]string(nil), s.results[i].Choices...)
		}
		data["results"] = results
	}
	return Snapshot{Round: s.round, Total: snapshotRounds, Phase: s.phase, Title: title, Instruction: instruction, Scores: scores, Locked: locked, Data: data}
}
