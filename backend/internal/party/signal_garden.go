package party

import (
	"fmt"
	"math/rand"
	"sort"
	"strconv"
	"time"
)

const gardenSize = 6
const gardenRounds = 6

var gardenSymbols = [...]string{"leaf", "sun", "drop", "star", "moon"}

type gardenReveal struct {
	Player    string `json:"player"`
	Cells     []int  `json:"cells"`
	Points    int    `json:"points"`
	Claimants int    `json:"claimants"`
}

type signalGarden struct {
	rng       *rand.Rand
	players   []string
	scores    map[string]int
	board     []string
	round     int
	phase     string
	choices   map[string]int
	reveals   []gardenReveal
	harvested []int
}

func NewSignalGarden(players []string, seed int64) (Engine, error) {
	if len(players) < 1 || len(players) > 6 {
		return nil, fmt.Errorf("Signal Garden requires 1–6 players")
	}
	g := &signalGarden{rng: rand.New(rand.NewSource(seed)), players: append([]string(nil), players...), scores: make(map[string]int, len(players)), board: make([]string, gardenSize*gardenSize), round: 1, phase: "playing", choices: map[string]int{}}
	for _, p := range players {
		if _, exists := g.scores[p]; exists || p == "" {
			return nil, fmt.Errorf("invalid player roster")
		}
		g.scores[p] = 0
	}
	for i := range g.board {
		g.board[i] = g.randomSymbol()
	}
	g.ensureCluster()
	return g, nil
}

func (g *signalGarden) randomSymbol() string { return gardenSymbols[g.rng.Intn(len(gardenSymbols))] }

// Return the entire orthogonally connected component, in canonical index order.
func (g *signalGarden) cluster(index int) []int {
	if index < 0 || index >= len(g.board) {
		return nil
	}
	seen := make([]bool, len(g.board))
	queue := []int{index}
	seen[index] = true
	for head := 0; head < len(queue); head++ {
		i := queue[head]
		neighbors := [...]int{-1, -1, -1, -1}
		if i%gardenSize > 0 {
			neighbors[0] = i - 1
		}
		if i%gardenSize < gardenSize-1 {
			neighbors[1] = i + 1
		}
		if i >= gardenSize {
			neighbors[2] = i - gardenSize
		}
		if i+gardenSize < len(g.board) {
			neighbors[3] = i + gardenSize
		}
		for _, j := range neighbors {
			if j >= 0 && !seen[j] && g.board[j] == g.board[index] {
				seen[j] = true
				queue = append(queue, j)
			}
		}
	}
	sort.Ints(queue)
	return queue
}

// Guarantee at least one valid move, even on an unusually sparse board.
func (g *signalGarden) ensureCluster() {
	for i := range g.board {
		if len(g.cluster(i)) > 1 {
			return
		}
	}
	i := g.rng.Intn(len(g.board))
	j := i + 1
	if i%gardenSize == gardenSize-1 {
		j = i - 1
	}
	g.board[j] = g.board[i]
}

func (g *signalGarden) Snapshot(viewer string) Snapshot {
	scores := make(map[string]int, len(g.scores))
	locked := make([]string, 0, len(g.choices))
	for _, p := range g.players {
		scores[p] = g.scores[p]
		if _, ok := g.choices[p]; ok {
			locked = append(locked, p)
		}
	}
	data := map[string]any{"size": gardenSize, "tiles": append([]string(nil), g.board...)}
	if choice, ok := g.choices[viewer]; ok {
		data["own_cluster"] = g.cluster(choice)
	}
	if g.phase != "playing" {
		reveals := make([]gardenReveal, len(g.reveals))
		for i, r := range g.reveals {
			reveals[i] = r
			reveals[i].Cells = append([]int(nil), r.Cells...)
		}
		data["reveals"] = reveals
		data["harvested"] = append([]int(nil), g.harvested...)
	}
	return Snapshot{Round: g.round, Total: gardenRounds, Phase: g.phase, Title: "Signal Garden", Instruction: "Choose a connected cluster of two or more matching signals. Each tile is worth 10 points; shared claims split the points equally. Choices stay hidden until reveal.", Scores: scores, Locked: locked, Data: data}
}

func (g *signalGarden) Act(player string, action Action) error {
	if _, ok := g.scores[player]; !ok {
		return fmt.Errorf("not an active player")
	}
	if g.phase != "playing" {
		return fmt.Errorf("claims are closed")
	}
	if _, exists := g.choices[player]; exists {
		return fmt.Errorf("claim already locked")
	}
	if action.Kind != "claim" {
		return fmt.Errorf("invalid garden action")
	}
	index, err := strconv.Atoi(action.Choice)
	if err != nil || index < 0 || index >= len(g.board) {
		return fmt.Errorf("invalid tile")
	}
	cells := g.cluster(index)
	if len(cells) < 2 {
		return fmt.Errorf("choose a cluster of two or more matching signals")
	}
	g.choices[player] = cells[0] // every anchor in the same cluster has one canonical identity
	return nil
}

func (g *signalGarden) Ready() bool { return g.phase == "playing" && len(g.choices) == len(g.players) }
func (g *signalGarden) Duration() time.Duration {
	if g.phase == "playing" {
		return 35 * time.Second
	}
	if g.phase == "reveal" {
		return 7 * time.Second
	}
	return 0
}
func (g *signalGarden) Advance() {
	switch g.phase {
	case "playing":
		claimants := map[int]int{}
		for _, c := range g.choices {
			claimants[c]++
		}
		g.reveals = make([]gardenReveal, 0, len(g.choices))
		harvested := make([]bool, len(g.board))
		for _, p := range g.players {
			if c, ok := g.choices[p]; ok {
				cells := g.cluster(c)
				count := claimants[c]
				points := len(cells) * 10 / count
				g.scores[p] += points
				g.reveals = append(g.reveals, gardenReveal{Player: p, Cells: cells, Points: points, Claimants: count})
				for _, i := range cells {
					harvested[i] = true
				}
			} else {
				g.reveals = append(g.reveals, gardenReveal{Player: p, Cells: []int{}})
			}
		}
		g.harvested = make([]int, 0, len(g.board))
		for i, used := range harvested {
			if used {
				g.harvested = append(g.harvested, i)
			}
		}
		g.phase = "reveal"
	case "reveal":
		if g.round >= gardenRounds {
			g.phase = "done"
			return
		}
		for _, i := range g.harvested {
			g.board[i] = g.randomSymbol()
		}
		g.ensureCluster()
		g.round++
		g.phase = "playing"
		g.choices = map[string]int{}
		g.reveals = nil
		g.harvested = nil
	}
}
