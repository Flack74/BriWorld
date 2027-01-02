package party

import (
	"fmt"
	"math/rand"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

const museumRounds = 3

type museumExhibit struct {
	ID, Name, Material, Gallery, Shape, Tint string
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
	players         []string
	rng             *rand.Rand
	round           int
	stage           string
	phase           string
	scores          map[string]int
	thieves         []string
	thief           string
	target          museumExhibit
	exhibits        []museumExhibit
	deck            []museumExhibit
	scenarios       []museumScenario
	scenario        museumScenario
	evidence        map[string]museumEvidence
	stationReports  map[string]string
	forged          bool
	verifiedAlibi   string
	verifiedExhibit string
	clues           map[string]string
	pins            map[string]bool
	statements      map[string]bool
	inspected       map[string]string
	notes           map[string]string
	board           []museumStatement
	locks           map[string]bool
	ballots         map[string]museumBallot
	results         []museumResult
	caught          bool
}

type museumEvidence struct{ Alibi, Excluded string }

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
	e.deck = append([]museumExhibit(nil), museumExhibits...)
	rng.Shuffle(len(e.deck), func(i, j int) { e.deck[i], e.deck[j] = e.deck[j], e.deck[i] })
	e.scenarios = append([]museumScenario(nil), museumScenarios...)
	rng.Shuffle(len(e.scenarios), func(i, j int) { e.scenarios[i], e.scenarios[j] = e.scenarios[j], e.scenarios[i] })
	e.newCase()
	return e, nil
}
func (e *midnightMuseum) newCase() {
	e.round++
	e.phase = "playing"
	e.stage = "investigate"
	e.thief = e.thieves[e.round-1]
	e.exhibits = append([]museumExhibit(nil), e.deck[(e.round-1)*4:e.round*4]...)
	e.scenario = e.scenarios[e.round-1]
	e.target = e.exhibits[e.rng.Intn(4)]
	e.evidence = map[string]museumEvidence{}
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
	// The first case teaches elimination. Later cases introduce a forged
	// register: two equally plausible self-backed reports, only one verified.
	// Both hypotheses are consistent with every pinned clue until a station
	// authenticates the honest witness (or the corresponding untouched object).
	e.forged = e.round > 1
	excluded := []museumExhibit{}
	for _, x := range e.exhibits {
		if x.ID != e.target.ID {
			excluded = append(excluded, x)
		}
	}
	e.rng.Shuffle(len(excluded), func(i, j int) { excluded[i], excluded[j] = excluded[j], excluded[i] })
	staff := append([]string(nil), witnesses...)
	e.rng.Shuffle(len(staff), func(i, j int) { staff[i], staff[j] = staff[j], staff[i] })
	e.verifiedAlibi = staff[e.rng.Intn(len(staff))]
	e.verifiedExhibit = excluded[0].ID
	fakeAlibi := staff[e.rng.Intn(len(staff))]
	if e.forged {
		honestAmbiguous := staff[0]
		e.verifiedAlibi = honestAmbiguous
		e.evidence[honestAmbiguous] = museumEvidence{honestAmbiguous, excluded[0].ID}
		// The one honest candidate's object occurs exactly once. All remaining
		// genuine reports cycle over the other two exclusions; no other self
		// declaration exists, so exactly two hypotheses survive the pin board.
		remaining := staff[1:]
		shift := 1 + e.rng.Intn(len(remaining)-1)
		for i, p := range remaining {
			e.evidence[p] = museumEvidence{remaining[(i+shift)%len(remaining)], excluded[1+i%2].ID}
		}
		fakeAlibi = e.thief
	} else {
		alibis := append([]string(nil), staff...)
		shift := 1 + e.rng.Intn(len(alibis)-1)
		for i, p := range staff {
			e.evidence[p] = museumEvidence{alibis[(i+shift)%len(alibis)], excluded[i%len(excluded)].ID}
		}
	}
	e.evidence[e.thief] = museumEvidence{fakeAlibi, e.target.ID}
	for _, p := range e.players {
		ev := e.evidence[p]
		name := ""
		for _, x := range e.exhibits {
			if ev.Excluded == x.ID {
				name = x.Name
				break
			}
		}
		e.clues[p] = fmt.Sprintf(e.scenario.Alibi, ev.Alibi) + " " + fmt.Sprintf(e.scenario.Exclusion, name)
	}
	e.stationReports = map[string]string{
		"camera":  fmt.Sprintf(e.scenario.CameraReport, e.verifiedAlibi),
		"cabinet": fmt.Sprintf(e.scenario.CabinetReport, excluded[0].Name),
		"ledger":  fmt.Sprintf(e.scenario.LedgerReport, excluded[1].Name),
	}

}
func (e *midnightMuseum) stationReport(station string) string { return e.stationReports[station] }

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
	for _, x := range e.exhibits {
		exhibits = append(exhibits, map[string]string{"id": x.ID, "name": x.Name, "gallery": x.Gallery, "shape": x.Shape, "tint": x.Tint})
	}
	rule := "All witness reports clear another person and one exhibit. The thief’s planted report is unverified."
	if e.forged {
		rule = "Two visitor records may appear to clear their own authors. One was forged. Compare the verified staff or cabinet record against the pinned clues before accusing."
	}
	data := map[string]any{"stage": e.stage, "case_rule": rule, "forged_register": e.forged, "case_title": e.scenario.Title, "case_brief": e.scenario.Brief, "players": append([]string(nil), e.players...), "exhibits": exhibits, "board": append([]museumStatement{}, e.board...), "stations": []map[string]string{
		{"id": "camera", "title": e.scenario.Camera, "description": "Recover a verified staff alibi."},
		{"id": "cabinet", "title": e.scenario.Cabinet, "description": "Rule out a recorded exhibit."},
		{"id": "ledger", "title": e.scenario.Ledger, "description": "Check another independent record."},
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

func validMuseumStatement(s string) bool {
	if s == "" || len(s) > 256 || utf8.RuneCountInString(s) > 160 || !utf8.ValidString(s) {
		return false
	}
	visible := false
	for _, r := range s {
		if unicode.IsControl(r) && r != '\n' && r != '\t' {
			return false
		}
		if unicode.IsLetter(r) || unicode.IsNumber(r) || unicode.IsPunct(r) || unicode.IsSymbol(r) {
			visible = true
		}
	}
	return visible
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
			if e.statements[player] || !validMuseumStatement(t) {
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
	for _, x := range e.exhibits {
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
		for _, x := range e.exhibits {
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
