package party

import (
	"errors"
	"math/rand"
	"time"
)

type splitPrompt struct {
	Label string
	A, B  string
}

var splitPrompts = []splitPrompt{
	{"You can summon one animal to help you with chores.", "A very organized octopus", "A suspiciously strong hamster"},
	{"For the next week, your life has one sound effect.", "Every door plays a fanfare", "Every sneeze sounds like a tiny trumpet"},
	{"Your group is trapped in an empty theme park for an hour.", "Explore the roller coasters", "Raid the snack stands"},
	{"Would you rather have an inconvenient superpower?", "Fly only two feet above ground", "Turn invisible only when nobody looks"},
	{"A mysterious wizard offers you one strange pet.", "A dragon the size of a cat", "A cat the size of a dragon"},
	{"One item can talk, but never stops.", "Your backpack", "Your fridge"},
	{"You must choose your team's mascot.", "A duck in a helmet", "A raccoon with a clipboard"},
	{"Which epic contest would your team win?", "Building a terrible blanket fort", "Making the funniest fake commercial"},
	{"Choose a lifetime supply of one impossible snack.", "Popcorn that never gets stale", "Ice cream that never melts"},
	{"Your GPS gets a personality.", "An overly dramatic narrator", "A brutally honest best friend"},
	{"The group gets one silly rule for game night.", "Celebrate every wrong answer", "Everyone must invent a team handshake"},
	{"A magical elevator takes you anywhere, but only to one type of place.", "Every rooftop in the world", "Every secret underground room"},
	{"You have one extra holiday day. What would you do?", "Explore the city", "Relax on a beach"},
	{"Which superpower would you pick for a day?", "Teleport anywhere", "Understand any language"},
	{"A friend plans your dinner. Which sounds better?", "A surprise meal", "Your favourite meal"},
	{"Choose your dream commute.", "Scenic train ride", "Instant teleportation"},
	{"Which would you rather learn overnight?", "Play an instrument", "Speak another language"},
	{"Your group gets a mystery weekend trip.", "Mountain cabin", "Seaside town"},
	{"Which game night sounds more fun?", "A strategic board game", "A chaotic party game"},
	{"You can visit any museum after closing time.", "Art museum", "Natural history museum"},
	{"Your new robot assistant does one thing.", "Cooks every meal", "Cleans everything"},
	{"What's your travel souvenir?", "A local postcard", "A memorable photo"},
	{"Which adventure would you choose?", "A night under desert stars", "A sunrise above clouds"},
	{"You can have one amazing skill.", "Perfect memory", "Perfect sense of direction"},
	{"You're choosing a movie night.", "Mystery with twists", "Comedy with friends"},
	{"What would you rather find on a treasure hunt?", "An old secret map", "A mysterious locked box"},
	{"A free afternoon opens up. Pick a plan.", "Make something creative", "Learn something new"},
	{"Choose the ultimate road-trip companion.", "A perfect music playlist", "Endless fascinating podcasts"},
	{"Which fictional journey sounds more exciting?", "An expedition through space", "An underwater expedition"},
	{"If your team could unlock a bonus...", "Double points once", "A second chance once"},
	{"Your ideal travel pace?", "Plan every stop", "Discover as you go"},
	{"Pick a challenge for your group.", "Puzzle escape room", "Cooking competition"},
	{"Which would you rather explore?", "An ancient library", "An abandoned observatory"},
	{"You get unlimited tickets for a year.", "Trains", "Museums"},
	{"Which skill wins your vote?", "Solving riddles", "Finding hidden places"},
	{"You're the host. What do you serve?", "Sweet snacks", "Savoury snacks"},
	{"Pick a way to remember a trip.", "Write a travel journal", "Make a short travel film"},
	{"Your team has one hour. Which mission?", "Find hidden clues", "Build a strange invention"},
	{"Choose a place to watch the sky.", "A quiet rooftop", "A remote mountain"},
	{"Which imaginary shop would you visit?", "Books that answer questions", "Maps of undiscovered places"},
	{"A friendly tournament starts today.", "Speed challenges", "Slow strategic puzzles"},
	{"What's more satisfying in a game?", "A clever comeback", "A perfect first attempt"},
}

const splitRounds = 6

type splitVote struct {
	choice     string
	prediction int
}

type splitResult struct {
	Player     string `json:"player"`
	Choice     string `json:"choice"`
	Prediction int    `json:"prediction"`
	Actual     int    `json:"actual"`
	Points     int    `json:"points"`
	Abstained  bool   `json:"abstained"`
}

type splitDecision struct {
	players []string
	members map[string]bool
	prompts []splitPrompt
	round   int
	phase   string
	votes   map[string]splitVote
	scores  map[string]int
	results []splitResult
}

func NewSplitDecision(players []string, seed int64) (Engine, error) {
	if len(players) < 2 || len(players) > 6 {
		return nil, errors.New("Split Decision requires 2–6 players")
	}
	s := &splitDecision{
		players: append([]string(nil), players...),
		members: make(map[string]bool, len(players)),
		scores:  make(map[string]int, len(players)),
		votes:   make(map[string]splitVote, len(players)),
		phase:   "playing",
		round:   1,
	}
	for _, p := range players {
		if p == "" || s.members[p] {
			return nil, errors.New("Invalid or duplicate player")
		}
		s.members[p] = true
		s.scores[p] = 0
	}
	rng := rand.New(rand.NewSource(seed))
	for _, i := range rng.Perm(len(splitPrompts))[:splitRounds] {
		s.prompts = append(s.prompts, splitPrompts[i])
	}
	return s, nil
}

func (s *splitDecision) Act(player string, action Action) error {
	if !s.members[player] {
		return errors.New("Player is not in this game")
	}
	if s.phase != "playing" {
		return errors.New("Voting is closed")
	}
	if action.Kind != "vote" || (action.Choice != "A" && action.Choice != "B") ||
		action.Number < 0 || action.Number >= len(s.players) ||
		len(action.Choices) != 0 || action.Text != "" {
		return errors.New("Choose A or B and predict the number of other A votes")
	}
	if _, ok := s.votes[player]; ok {
		return errors.New("Vote already locked for this round")
	}
	s.votes[player] = splitVote{choice: action.Choice, prediction: action.Number}
	return nil
}

func (s *splitDecision) Ready() bool {
	return s.phase == "playing" && len(s.votes) == len(s.players)
}

func (s *splitDecision) Advance() {
	switch s.phase {
	case "playing":
		totalA := 0
		for _, v := range s.votes {
			if v.choice == "A" {
				totalA++
			}
		}
		s.results = make([]splitResult, 0, len(s.players))
		for _, player := range s.players {
			vote, exists := s.votes[player]
			if !exists {
				s.results = append(s.results, splitResult{Player: player, Abstained: true})
				continue
			}
			actual := totalA
			if vote.choice == "A" {
				actual--
			}
			// Abstentions count as neither A nor B. Exact predictions earn the
			// full reward; a one-away prediction earns a small consolation
			// only when there are at least three players.
			points := 0
			switch delta := actual - vote.prediction; {
			case delta == 0:
				points = 100
			case len(s.players) >= 3 && (delta == 1 || delta == -1):
				points = 30
			}
			s.scores[player] += points
			s.results = append(s.results, splitResult{
				Player: player, Choice: vote.choice, Prediction: vote.prediction,
				Actual: actual, Points: points,
			})
		}
		s.phase = "reveal"
	case "reveal":
		if s.round >= len(s.prompts) {
			s.phase = "done"
			return
		}
		s.round++
		s.votes = make(map[string]splitVote, len(s.players))
		s.results = nil
		s.phase = "playing"
	}
}

func (s *splitDecision) Snapshot(viewer string) Snapshot {
	prompt := s.prompts[s.round-1]
	locked := make([]string, 0, len(s.votes))
	for _, player := range s.players {
		if _, ok := s.votes[player]; ok {
			locked = append(locked, player)
		}
	}
	scores := make(map[string]int, len(s.scores))
	for p, score := range s.scores {
		scores[p] = score
	}
	d := map[string]any{
		"prompt": prompt.Label, "option_a": prompt.A, "option_b": prompt.B,
		"player_count": len(s.players),
		"players":      append([]string(nil), s.players...),
	}
	if vote, ok := s.votes[viewer]; ok {
		d["my_choice"] = vote.choice
		d["my_prediction"] = vote.prediction
	}
	if s.phase != "playing" {
		a, b, abstain := 0, 0, 0
		for _, result := range s.results {
			switch result.Choice {
			case "A":
				a++
			case "B":
				b++
			default:
				abstain++
			}
		}
		d["count_a"], d["count_b"], d["abstained"] = a, b, abstain
		d["results"] = append([]splitResult(nil), s.results...)
	}
	return Snapshot{
		Round: s.round, Total: len(s.prompts), Phase: s.phase,
		Title:       "Split Decision",
		Instruction: "Choose what you would actually do, then predict how many OTHER players will choose A. No votes count as abstentions.",
		Scores:      scores, Locked: locked, Data: d,
	}
}

func (s *splitDecision) Duration() time.Duration {
	switch s.phase {
	case "playing":
		return 30 * time.Second
	case "reveal":
		return 10 * time.Second
	default:
		return 0
	}
}
