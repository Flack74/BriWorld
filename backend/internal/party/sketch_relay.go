package party

import (
	"errors"
	"fmt"
	"math/rand"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

// Sketch Relay is a simultaneous telephone game. No drawings or guesses are
// sent room-wide until the relay is over. A 48x32 picture uses exactly 768
// URL-safe symbols (two 3-bit palette indices per symbol) and is never decoded
// into an unbounded image upload.
const sketchWidth = 48
const sketchHeight = 32
const sketchEncodedSize = sketchWidth * sketchHeight / 2
const sketchAlphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
const sketchRounds = 2

var sketchPrompts = []string{
	"A dinosaur wearing a tiny crown", "A penguin driving a bus",
	"A fox stealing a slice of pizza", "A ghost with a birthday cake",
	"A cat riding a skateboard", "An astronaut juggling lemons",
	"A snail carrying a suitcase", "A bear playing the drums",
	"A robot walking a dog", "An octopus making pancakes",
	"A rabbit flying a kite", "A dragon reading a book",
	"A frog sipping tea", "A shark wearing sunglasses",
	"A giraffe painting a portrait", "A raccoon opening an umbrella",
	"A turtle riding a bicycle", "A mouse climbing a ladder",
	"A whale holding a balloon", "A chicken in a rocket",
	"A squirrel baking a pie", "A crocodile driving a train",
	"A flamingo wearing boots", "A sheep playing chess",
	"A dog balancing a stack of books", "A seal carrying a lantern",
	"A monkey holding an enormous banana", "An owl playing a trumpet",
	"A jellyfish wearing a bow tie", "A hedgehog in a paper boat",
	"A koala building a snowman", "A cow roller skating",
	"A bee carrying a flower", "A crab taking a photograph",
	"A panda with a paintbrush", "A wolf blowing bubbles",
}

type sketchEntry struct {
	Kind    string `json:"kind"`
	Text    string `json:"text,omitempty"`
	Drawing string `json:"drawing,omitempty"`
	By      string `json:"by,omitempty"`
	Passed  bool   `json:"passed,omitempty"`
	// Fidelity is calculated only when the anonymous vote closes.
	Fidelity string `json:"fidelity,omitempty"`
}

type sketchChain struct {
	ID      string        `json:"id"`
	Prompt  string        `json:"prompt"`
	Entries []sketchEntry `json:"entries"`
	Votes   int           `json:"votes,omitempty"`
}

type sketchRelay struct {
	players []string
	member  map[string]int
	rng     *rand.Rand
	prompts []string
	round   int
	step    int
	stages  int
	phase   string
	stage   string
	chains  []sketchChain
	// chainAt maps a rotation slot to a randomized chain storage index.
	chainAt   []int
	locked    map[string]bool
	votes     map[string]string
	scores    map[string]int
	roundGain map[string]int
}

func NewSketchRelay(players []string, seed int64) (Engine, error) {
	if len(players) < 2 || len(players) > 8 {
		return nil, errors.New("Sketch Relay supports 2–8 players")
	}
	s := &sketchRelay{
		players: append([]string(nil), players...), member: map[string]int{},
		rng: rand.New(rand.NewSource(seed)), round: 1, phase: "playing",
		scores: map[string]int{}, stages: len(players),
	}
	if s.stages > 4 {
		s.stages = 4
	}
	for i, player := range players {
		if strings.TrimSpace(player) == "" {
			return nil, errors.New("Invalid player")
		}
		if _, ok := s.member[player]; ok {
			return nil, errors.New("Duplicate player")
		}
		s.member[player], s.scores[player] = i, 0
	}
	s.prompts = selectSketchPrompts(s.rng, sketchRounds*len(s.players))
	if len(s.prompts) != sketchRounds*len(s.players) {
		return nil, errors.New("Insufficient unique sketch prompts")
	}
	s.beginRound()
	return s, nil
}

func (s *sketchRelay) beginRound() {
	s.phase, s.stage, s.step = "playing", "draw", 0
	s.locked, s.votes, s.roundGain = map[string]bool{}, map[string]string{}, map[string]int{}
	n := len(s.players)
	s.chainAt = s.rng.Perm(n)
	s.chains = make([]sketchChain, n)
	for i := range s.chains {
		s.chains[i] = sketchChain{
			ID: fmt.Sprintf("film-%02d", i+1), Prompt: s.prompts[(s.round-1)*n+i],
			Entries: make([]sketchEntry, 0, s.stages),
		}
	}
}

func (s *sketchRelay) assignedChain(slot int) *sketchChain {
	base := (slot - s.step + len(s.players)) % len(s.players)
	return &s.chains[s.chainAt[base]]
}

func validSketchDrawing(parts []string) (string, bool) {
	if len(parts) != 6 {
		return "", false
	}
	for _, part := range parts {
		if len(part) != 128 {
			return "", false
		}
	}
	drawing := strings.Join(parts, "")
	if len(drawing) != sketchEncodedSize {
		return "", false
	}
	pixels := 0
	for _, ch := range drawing {
		v := strings.IndexRune(sketchAlphabet, ch)
		if v < 0 {
			return "", false
		}
		if v/8 != 0 {
			pixels++
		}
		if v%8 != 0 {
			pixels++
		}
	}
	return drawing, pixels >= 4
}

func validSketchCaption(text string) (string, bool) {
	text = strings.TrimSpace(text)
	n := utf8.RuneCountInString(text)
	if n < 2 || n > 100 || !utf8.ValidString(text) || len(text) > 256 {
		return "", false
	}
	hasLetterOrNumber := false
	for _, ch := range text {
		if unicode.IsControl(ch) || unicode.Is(unicode.Cf, ch) {
			return "", false
		}
		if unicode.IsLetter(ch) || unicode.IsNumber(ch) {
			hasLetterOrNumber = true
		}
	}
	return text, hasLetterOrNumber
}

func (s *sketchRelay) Act(player string, a Action) error {
	slot, ok := s.member[player]
	if !ok || s.phase != "playing" {
		return errors.New("This relay is closed")
	}
	if s.locked[player] {
		return errors.New("You already passed this turn")
	}
	if a.Number != 0 {
		return errors.New("Invalid relay action")
	}
	switch s.stage {
	case "draw":
		if a.Kind != "draw" || a.Choice != "" || a.Text != "" {
			return errors.New("Finish your drawing before passing")
		}
		drawing, valid := validSketchDrawing(a.Choices)
		if !valid {
			return errors.New("Add at least four coloured pixels before passing")
		}
		chain := s.assignedChain(slot)
		chain.Entries = append(chain.Entries, sketchEntry{Kind: "drawing", Drawing: drawing, By: player})
	case "guess":
		if a.Kind != "caption" || a.Choice != "" || len(a.Choices) != 0 {
			return errors.New("Write a short caption for this drawing")
		}
		caption, valid := validSketchCaption(a.Text)
		if !valid {
			return errors.New("Write a caption of 2–100 characters")
		}
		chain := s.assignedChain(slot)
		chain.Entries = append(chain.Entries, sketchEntry{Kind: "caption", Text: caption, By: player})
	case "vote":
		if a.Kind != "vote" || a.Text != "" || len(a.Choices) != 0 {
			return errors.New("Pick your favourite relay")
		}
		if a.Choice == s.chains[s.chainAt[slot]].ID {
			return errors.New("Vote for a relay you didn't start")
		}
		found := false
		for i := range s.chains {
			if s.chains[i].ID == a.Choice {
				found = true
				break
			}
		}
		if !found {
			return errors.New("Unknown relay")
		}
		s.votes[player] = a.Choice
	default:
		return errors.New("Invalid relay stage")
	}
	s.locked[player] = true
	return nil
}

func (s *sketchRelay) Ready() bool {
	return s.phase == "playing" && len(s.locked) == len(s.players)
}

func (s *sketchRelay) Duration() time.Duration {
	switch s.stage {
	case "draw":
		return 75 * time.Second
	case "guess":
		return 32 * time.Second
	case "vote":
		return 50 * time.Second
	case "reveal":
		// Eight parallel films need longer than two to read the names and
		// compare the funny transformations before the next round.
		return time.Duration(14+2*(len(s.players)-2)) * time.Second
	default:
		return time.Second
	}
}

// Timeout passes never fabricate a player's contribution. The recipient sees
// a deliberately blank card, and the gallery preserves that fact.
func (s *sketchRelay) finishStep() {
	for i, p := range s.players {
		if s.locked[p] {
			continue
		}
		chain := s.assignedChain(i)
		kind := "drawing"
		if s.stage == "guess" {
			kind = "caption"
		}
		chain.Entries = append(chain.Entries, sketchEntry{Kind: kind, By: p, Passed: true})
	}
}

func sketchWords(text string) map[string]bool {
	out := map[string]bool{}
	ignored := map[string]bool{"a": true, "an": true, "the": true, "of": true, "and": true, "is": true, "in": true, "with": true, "on": true, "to": true, "at": true, "very": true}
	words := strings.FieldsFunc(strings.ToLower(text), func(r rune) bool {
		return !unicode.IsLetter(r) && !unicode.IsNumber(r)
	})
	for _, word := range words {
		if ignored[word] || len(word) < 2 {
			continue
		}
		if len(word) > 5 && strings.HasSuffix(word, "ing") {
			word = strings.TrimSuffix(word, "ing")
		} else if len(word) > 3 && strings.HasSuffix(word, "s") && !strings.HasSuffix(word, "ss") {
			word = strings.TrimSuffix(word, "s")
		}
		out[word] = true
	}
	return out
}

func sketchCaptionMatch(prompt, caption string) bool {
	a, b := sketchWords(prompt), sketchWords(caption)
	if len(a) == 0 || len(b) == 0 {
		return false
	}
	matches := 0
	for word := range a {
		if b[word] {
			matches++
		}
	}
	// A generous 60% keyword match encourages creativity without requiring
	// literal punctuation/spelling. No external moderation/AI services.
	minimum := 2
	if len(a) == 1 {
		minimum = 1
	}
	return matches >= minimum && matches*5 >= len(a)*3 && matches*2 >= len(b)
}

func (s *sketchRelay) award(player string, points int) {
	s.scores[player] += points
	s.roundGain[player] += points
}

// captionFidelity measures the actual instruction the preceding artist received.
// A relay can intentionally transform, so a late caption need not match the
// original secret to be accurate. Missed legs do not fabricate evidence.
func captionFidelity(chain sketchChain, j int) string {
	if j < 1 || j >= len(chain.Entries) || chain.Entries[j].Kind != "caption" || chain.Entries[j].Passed {
		return ""
	}
	drawing := chain.Entries[j-1]
	if drawing.Kind != "drawing" || drawing.Passed {
		return "restart"
	}
	clue := chain.Prompt
	if j >= 2 {
		previous := chain.Entries[j-2]
		if previous.Kind != "caption" || previous.Passed {
			return "restart"
		}
		clue = previous.Text
	}
	if sketchCaptionMatch(clue, chain.Entries[j].Text) {
		return "match"
	}
	return "twist"
}

func (s *sketchRelay) revealRound() {
	for i := range s.chains {
		chain := &s.chains[i]
		chain.Votes = 0
		for _, vote := range s.votes {
			if vote == chain.ID {
				chain.Votes++
			}
		}
		for j, entry := range chain.Entries {
			if entry.Passed {
				continue
			}
			s.award(entry.By, 20+10*chain.Votes)
			if entry.Kind == "caption" {
				fidelity := captionFidelity(*chain, j)
				chain.Entries[j].Fidelity = fidelity
				if fidelity == "match" {
					s.award(entry.By, 40)
					s.award(chain.Entries[j-1].By, 15)
				}
			}
		}
	}
	s.phase, s.stage = "reveal", "reveal"
	s.locked = map[string]bool{}
}

func (s *sketchRelay) Advance() {
	if s.phase == "done" {
		return
	}
	if s.phase == "reveal" {
		if s.round >= sketchRounds {
			s.phase = "done"
			s.stage = "reveal"
		} else {
			s.round++
			s.beginRound()
		}
		return
	}
	if s.stage == "vote" {
		s.revealRound()
		return
	}
	s.finishStep()
	if s.step+1 < s.stages {
		s.step++
		if s.step%2 == 0 {
			s.stage = "draw"
		} else {
			s.stage = "guess"
		}
		s.locked = map[string]bool{}
		return
	}
	// A two-person vote would only have one available option each.
	if len(s.players) < 3 {
		s.revealRound()
		return
	}
	s.stage, s.locked = "vote", map[string]bool{}
}

func (s *sketchRelay) Snapshot(viewer string) Snapshot {
	scores, locked := map[string]int{}, []string{}
	for _, player := range s.players {
		scores[player] = s.scores[player]
		if s.locked[player] {
			locked = append(locked, player)
		}
	}
	data := map[string]any{
		"stage": s.stage, "step": s.step + 1, "steps": s.stages,
		"width": sketchWidth, "height": sketchHeight,
	}
	title, instruction := "Sketch Relay", "Each new hand changes the story."
	slot, member := s.member[viewer]
	if s.stage == "draw" || s.stage == "guess" {
		if s.stage == "draw" {
			title, instruction = "Draw the clue", "Draw your private prompt. Don't write the answer!"
		} else {
			title, instruction = "Caption the sketch", "What do you think this person drew? Write your best guess."
		}
		if member {
			chain := s.assignedChain(slot)
			if s.step == 0 {
				data["prompt"] = chain.Prompt
			} else {
				prev := chain.Entries[s.step-1]
				// Pass the previous card only, with no author identity or
				// original prompt, even if this is a later leg.
				prev.By = ""
				data["input"] = prev
			}
			if s.locked[viewer] && len(chain.Entries) > s.step {
				own := chain.Entries[s.step]
				own.By = ""
				data["own"] = own
			}
		}
	} else if s.stage == "vote" {
		title, instruction = "The gallery is open", "Watch the stories evolve. Vote for a relay you didn't start."
	} else {
		title, instruction = "The great reveal", "See who interpreted each clue and celebrate the best surprises."
	}
	if s.stage == "vote" || s.stage == "reveal" {
		gallery := make([]sketchChain, len(s.chains))
		for i, chain := range s.chains {
			gallery[i] = chain
			gallery[i].Entries = append([]sketchEntry(nil), chain.Entries...)
			if s.stage == "vote" {
				gallery[i].Votes = 0
				for j := range gallery[i].Entries {
					gallery[i].Entries[j].By = ""
					gallery[i].Entries[j].Fidelity = ""
				}
			}
		}
		data["gallery"] = gallery
		if member {
			data["own_chain"] = s.chains[s.chainAt[slot]].ID
			if vote := s.votes[viewer]; vote != "" {
				data["own_vote"] = vote
			}
		}
		if s.stage == "reveal" {
			gains := map[string]int{}
			for _, p := range s.players {
				gains[p] = s.roundGain[p]
			}
			data["round_points"] = gains
		}
	}
	return Snapshot{Round: s.round, Total: sketchRounds, Phase: s.phase, Title: title, Instruction: instruction, Scores: scores, Locked: locked, Data: data}
}
