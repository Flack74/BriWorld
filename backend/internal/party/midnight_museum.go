package party

import (
	"fmt"
	"math/rand"
	"strings"
	"time"
	"unicode/utf8"
)

const museumRounds = 3

type museumExhibit struct {
	ID, Name, Material, Gallery string
}
type museumStatement struct {
	Player string `json:"player"`
	Text   string `json:"text"`
	Kind   string `json:"kind"`
}
type museumBallot struct {
	Suspect string `json:"suspect"`
	Object  string `json:"object"`
}
type museumResult struct {
	Player  string `json:"player"`
	Suspect string `json:"suspect"`
	Object  string `json:"object"`
	Points  int    `json:"points"`
	Thief   bool   `json:"thief"`
}
type midnightMuseum struct {
	players    []string
	rng        *rand.Rand
	round      int
	stage      string
	phase      string
	scores     map[string]int
	thieves    []string
	thief      string
	target     museumExhibit
	clues      map[string]string
	pins       map[string]bool
	statements map[string]bool
	inspected  map[string]string
	notes      map[string]string
	board      []museumStatement
	locks      map[string]bool
	ballots    map[string]museumBallot
	results    []museumResult
	caught     bool
}

var museumExhibits = []museumExhibit{
	{"opal", "Moon Opal", "glass", "Moon Gallery"},
	{"astrolabe", "Brass Astrolabe", "metal", "Navigation Hall"},
	{"bird", "Jade Bird", "stone", "Botanical Wing"},
	{"clock", "Enchanted Clock", "metal", "Clockwork Room"},
}
var museumStations = []string{"camera", "cabinet", "ledger"}

func NewMidnightMuseum(players []string, seed int64) (Engine, error) {
	if len(players) < 4 || len(players) > 8 {
		return nil, fmt.Errorf("Midnight Museum supports 4–8 players")
	}
	scores := map[string]int{}
	for _, p := range players {
		if strings.TrimSpace(p) == "" {
			return nil, fmt.Errorf("invalid museum player")
		}
		if _, exists := scores[p]; exists {
			return nil, fmt.Errorf("duplicate museum player")
		}
		scores[p] = 0
	}
	rng := rand.New(rand.NewSource(seed))
	e := &midnightMuseum{players: append([]string(nil), players...), rng: rng, scores: scores}
	e.thieves = append([]string(nil), players...)
	rng.Shuffle(len(e.thieves), func(i, j int) { e.thieves[i], e.thieves[j] = e.thieves[j], e.thieves[i] })
	e.newCase()
	return e, nil
}
func (e *midnightMuseum) newCase() {
	e.round++
	e.phase = "playing"
	e.stage = "investigate"
	e.thief = e.thieves[e.round-1]
	e.target = museumExhibits[e.rng.Intn(len(museumExhibits))]
	e.clues = map[string]string{}
	e.pins = map[string]bool{}
	e.statements = map[string]bool{}
	e.inspected = map[string]string{}
	e.notes = map[string]string{}
	e.board = []museumStatement{}
	e.locks = map[string]bool{}
	e.ballots = map[string]museumBallot{}
	e.results = []museumResult{}
	e.caught = false
	witnesses := []string{}
	for _, p := range e.players {
		if p != e.thief {
			witnesses = append(witnesses, p)
		}
	}
	// Each genuine clue excludes one witness and one exhibit. Together they uniquely identify thief and object
	// while no single clue is decisive. The thief receives a plausible but false observation to pin as a bluff.
	excluded := []museumExhibit{}
	for _, x := range museumExhibits {
		if x.ID != e.target.ID {
			excluded = append(excluded, x)
		}
	}
	e.rng.Shuffle(len(excluded), func(i, j int) { excluded[i], excluded[j] = excluded[j], excluded[i] })
	// With minimum four players there are three non-thief witnesses: union of genuine exclusions covers all decoys.
	// Random derangement: no witness reports their own alibi and no fixed
	// cyclic relationship is exposed by roster order. Cap attempts and use
	// a rotated shuffled list as the guaranteed no-fixed-point fallback.
	alibis := append([]string(nil), witnesses...)
	found := false
	for attempt := 0; attempt < 32; attempt++ {
		e.rng.Shuffle(len(alibis), func(i, j int) { alibis[i], alibis[j] = alibis[j], alibis[i] })
		found = true
		for i, p := range witnesses {
			if p == alibis[i] {
				found = false
				break
			}
		}
		if found {
			break
		}
	}
	if !found {
		shift := 1 + e.rng.Intn(len(witnesses)-1)
		for i := range witnesses {
			alibis[i] = witnesses[(i+shift)%len(witnesses)]
		}
	}
	for i, p := range witnesses {
		alibi := alibis[i]
		exhibit := excluded[i%len(excluded)]
		e.clues[p] = fmt.Sprintf("Time-stamped entry log places %s outside the gallery during the blackout. The %s cabinet did not open.", alibi, exhibit.Name)
	}
	e.clues[e.thief] = fmt.Sprintf("Time-stamped entry log places %s outside the gallery during the blackout. The %s cabinet did not open.", witnesses[e.rng.Intn(len(witnesses))], e.target.Name)
}

func (e *midnightMuseum) stationReport(station string) string {
	switch station {
	case "camera":
		// Separate useful negative evidence, never names the culprit.
		for _, p := range e.players {
			if p != e.thief {
				return fmt.Sprintf("Camera archive: %s was at the information desk during the blackout.", p)
			}
		}
	case "cabinet":
		for _, x := range museumExhibits {
			if x.ID != e.target.ID {
				return fmt.Sprintf("Cabinet sensor: the %s remained sealed.", x.Name)
			}
		}
	case "ledger":
		return fmt.Sprintf("Inventory ledger: the missing exhibit is made of %s.", e.target.Material)
	}
	return ""
}

func (e *midnightMuseum) Snapshot(viewer string) Snapshot {
	scores := map[string]int{}
	locked := []string{}
	for _, p := range e.players {
		scores[p] = e.scores[p]
		if e.locks[p] {
			locked = append(locked, p)
		}
	}
	exhibits := []map[string]string{}
	for _, x := range museumExhibits {
		exhibits = append(exhibits, map[string]string{"id": x.ID, "name": x.Name, "gallery": x.Gallery})
	}
	data := map[string]any{"stage": e.stage, "players": append([]string(nil), e.players...), "exhibits": exhibits, "board": append([]museumStatement{}, e.board...), "stations": []map[string]string{
		{"id": "camera", "title": "Security camera", "description": "Recover part of the visitor log."},
		{"id": "cabinet", "title": "Cabinet sensor", "description": "Check one sealed display."},
		{"id": "ledger", "title": "Inventory desk", "description": "Read the exhibit material record."},
	}}
	if _, ok := e.scores[viewer]; ok && e.phase == "playing" {
		role := "witness"
		if viewer == e.thief {
			role = "thief"
			data["secret_object"] = e.target.Name
		}
		data["role"] = role
		data["clue"] = e.clues[viewer]
		data["pinned"] = e.pins[viewer]
		data["statement_sent"] = e.statements[viewer]
		data["inspect_used"] = e.inspected[viewer] != ""
		data["inspect_result"] = e.notes[viewer]
		if own, ok := e.ballots[viewer]; ok {
			data["own_ballot"] = own
		}
	}
	instruction := "Pin a clue, inspect one station, and discuss the evidence."
	if e.stage == "vote" {
		instruction = "Privately identify the thief and missing exhibit. Everyone casts a ballot."
	}
	if e.phase != "playing" {
		instruction = "The security shutters open. Here is what really happened."
		data["thief"] = e.thief
		data["target"] = e.target.Name
		data["target_id"] = e.target.ID
		data["caught"] = e.caught
		data["results"] = append([]museumResult{}, e.results...)
	}
	return Snapshot{Round: e.round, Total: museumRounds, Phase: e.phase, Title: "Midnight Museum", Instruction: instruction, Scores: scores, Locked: locked, Data: data}
}

func (e *midnightMuseum) Act(player string, action Action) error {
	if _, ok := e.scores[player]; !ok || e.phase != "playing" || e.locks[player] {
		return fmt.Errorf("Your investigation action is not available")
	}
	if e.stage == "investigate" {
		switch action.Kind {
		case "pin":
			if e.pins[player] {
				return fmt.Errorf("Clue already pinned")
			}
			e.pins[player] = true
			e.board = append(e.board, museumStatement{player, e.clues[player], "clue"})
		case "inspect":
			if e.inspected[player] != "" {
				return fmt.Errorf("Only one station inspection per case")
			}
			report := e.stationReport(action.Choice)
			if report == "" {
				return fmt.Errorf("Unknown museum station")
			}
			e.inspected[player] = action.Choice
			e.notes[player] = report
		case "share_inspection":
			if e.inspected[player] == "" || e.notes[player] == "" {
				return fmt.Errorf("Inspect a station first")
			}
			for _, x := range e.board {
				if x.Player == player && x.Kind == "inspection" {
					return fmt.Errorf("Inspection already shared")
				}
			}
			e.board = append(e.board, museumStatement{player, e.notes[player], "inspection"})
		case "statement":
			t := strings.TrimSpace(action.Text)
			if e.statements[player] || t == "" || len(t) > 256 || utf8.RuneCountInString(t) > 160 || !utf8.ValidString(t) {
				return fmt.Errorf("Share one short statement")
			}
			e.statements[player] = true
			e.board = append(e.board, museumStatement{player, t, "statement"})
		case "ready":
			e.locks[player] = true
		default:
			return fmt.Errorf("Unknown investigation action")
		}
		return nil
	}
	if e.stage != "vote" || action.Kind != "vote" || len(action.Choices) != 2 {
		return fmt.Errorf("Choose one suspect and one exhibit")
	}
	if _, ok := e.scores[action.Choices[0]]; !ok {
		return fmt.Errorf("Unknown museum suspect")
	}
	valid := false
	for _, x := range museumExhibits {
		if x.ID == action.Choices[1] {
			valid = true
		}
	}
	if !valid {
		return fmt.Errorf("Unknown museum exhibit")
	}
	e.ballots[player] = museumBallot{action.Choices[0], action.Choices[1]}
	e.locks[player] = true
	return nil
}
func (e *midnightMuseum) Ready() bool {
	return e.phase == "playing" && len(e.locks) == len(e.players)
}
func (e *midnightMuseum) Advance() {
	if e.phase == "done" {
		return
	}
	if e.phase == "reveal" {
		if e.round >= museumRounds {
			e.phase = "done"
			e.stage = "done"
		} else {
			e.newCase()
		}
		return
	}
	if e.stage == "investigate" {
		e.stage = "vote"
		e.locks = map[string]bool{}
		return
	}
	if e.stage != "vote" {
		return
	}
	votes := 0
	cast := 0
	for _, p := range e.players {
		if p != e.thief {
			if ballot, submitted := e.ballots[p]; submitted {
				cast++
				if ballot.Suspect == e.thief {
					votes++
				}
			}
		}
	}
	// A strict majority of all witnesses catches the thief. Timeout does not grant a participation bonus.
	e.caught = votes*2 > len(e.players)-1
	for _, p := range e.players {
		b, submitted := e.ballots[p]
		pts := 0
		if submitted {
			if p == e.thief {
				// Thief earns a comparable 100–150 points only if the group submitted at least half its ballots.
				if !e.caught && cast*2 >= len(e.players)-1 {
					pts = 150
				}
			} else {
				if b.Suspect == e.thief {
					pts += 100
				}
				if b.Object == e.target.ID {
					pts += 50
				}
			}
		}
		e.scores[p] += pts
		name := ""
		for _, x := range museumExhibits {
			if x.ID == b.Object {
				name = x.Name
			}
		}
		e.results = append(e.results, museumResult{p, b.Suspect, name, pts, p == e.thief})
	}
	e.phase = "reveal"
	e.stage = "reveal"
}
func (e *midnightMuseum) Duration() time.Duration {
	if e.phase == "reveal" {
		return 10 * time.Second
	}
	if e.phase == "done" {
		return 0
	}
	if e.stage == "vote" {
		return 30 * time.Second
	}
	return 55 * time.Second
}
