package party

import (
	"errors"
	"fmt"
	"math/rand"
	"strconv"
	"strings"
	"time"
)

var serviceIngredients = []string{"tomato", "cheese", "bread", "egg", "mushroom", "rice", "avocado", "carrot", "spinach", "pepper", "apple", "berry"}
var serviceGuests = []string{"Pip the fox", "Momo the cat", "Biscuit the bear", "Dot the owl", "Fern the rabbit", "Noodle the otter", "Kiwi the frog", "Marshmallow the panda"}
var serviceStations = []string{"Pantry", "Grill", "Garden", "Bakery", "Prep", "Market", "Garnish", "Cold station"}

type serviceTicket struct {
	Guest   string   `json:"guest"`
	Station string   `json:"station"`
	Recipe  []string `json:"recipe"`
}

type serviceSupply struct {
	ID         string `json:"id"`
	Ingredient string `json:"ingredient"`
}

type serviceDelivery struct {
	ID         string `json:"id"`
	Ingredient string `json:"ingredient"`
	From       string `json:"from"`
	To         string `json:"to"`
}

type serviceCall struct {
	Guest      string `json:"guest"`
	Player     string `json:"player"`
	Ingredient string `json:"ingredient"`
}

type serviceResult struct {
	Player    string        `json:"player"`
	Ticket    serviceTicket `json:"ticket"`
	Plate     []string      `json:"plate"`
	Delivered int           `json:"delivered"`
	Waste     int           `json:"waste"`
	Correct   bool          `json:"correct"`
	Points    int           `json:"points"`
}

type roomService struct {
	players                  []string
	index                    map[string]int
	rng                      *rand.Rand
	round, total             int
	phase, stage             string
	scores                   map[string]int
	tickets                  []serviceTicket
	supplies                 [][]serviceSupply
	calls                    []serviceCall
	dispatch                 map[string][]serviceDelivery
	plates                   map[string][]string
	results                  []serviceResult
	totalCorrect, totalWaste int
}

func NewRoomService(players []string, seed int64) (Engine, error) {
	if len(players) < 2 || len(players) > 8 {
		return nil, errors.New("Room Service requires 2–8 players")
	}
	s := &roomService{
		players: append([]string(nil), players...), index: map[string]int{}, rng: rand.New(rand.NewSource(seed)),
		round: 1, total: 4, phase: "playing", scores: map[string]int{},
	}
	for i, p := range players {
		if strings.TrimSpace(p) == "" {
			return nil, errors.New("Invalid player")
		}
		if _, ok := s.index[p]; ok {
			return nil, errors.New("Duplicate player")
		}
		s.index[p] = i
		s.scores[p] = 0
	}
	s.startWave()
	return s, nil
}

// Every ticket is solvable: one portion begins in its owner's station and
// the other in the next station. The shuffled third portion is a decoy.
func (s *roomService) startWave() {
	n := len(s.players)
	s.stage, s.phase = "dispatch", "playing"
	s.tickets = make([]serviceTicket, n)
	s.supplies = make([][]serviceSupply, n)
	s.calls = []serviceCall{}
	s.dispatch = map[string][]serviceDelivery{}
	s.plates = map[string][]string{}
	s.results = nil
	guests := s.rng.Perm(len(serviceGuests))
	for i := range s.players {
		ingredients := s.rng.Perm(len(serviceIngredients))
		s.tickets[i] = serviceTicket{serviceGuests[guests[i]], serviceStations[(i+s.round-1)%len(serviceStations)], []string{serviceIngredients[ingredients[0]], serviceIngredients[ingredients[1]]}}
	}
	for i := range s.players {
		own, previous := s.tickets[i].Recipe[0], s.tickets[(i+n-1)%n].Recipe[1]
		// The preceding ticket can request the same ingredient. Each supply
		// remains a separate portion identified by its slot, not its name.
		decoy := serviceIngredients[s.rng.Intn(len(serviceIngredients))]
		for decoy == own || decoy == previous {
			decoy = serviceIngredients[s.rng.Intn(len(serviceIngredients))]
		}
		items := []string{own, previous, decoy}
		s.rng.Shuffle(len(items), func(a, b int) { items[a], items[b] = items[b], items[a] })
		for j, ingredient := range items {
			s.supplies[i] = append(s.supplies[i], serviceSupply{fmt.Sprintf("%d-%d", i, j), ingredient})
		}
	}
}

func (s *roomService) deliveriesFor(player string) []serviceDelivery {
	list := []serviceDelivery{}
	for _, p := range s.players {
		for _, item := range s.dispatch[p] {
			if item.To == player {
				list = append(list, item)
			}
		}
	}
	return list
}

func (s *roomService) Act(player string, a Action) error {
	i, ok := s.index[player]
	if !ok {
		return errors.New("Only seated chefs can play")
	}
	if s.phase != "playing" {
		return errors.New("Service is closed")
	}
	if a.Text != "" || a.Number != 0 {
		return errors.New("Invalid service action")
	}
	switch s.stage {
	case "dispatch":
		if _, ok := s.dispatch[player]; ok {
			return errors.New("Your tray is already sent")
		}
		switch a.Kind {
		case "call":
			if len(a.Choices) != 0 || (a.Choice != s.tickets[i].Recipe[0] && a.Choice != s.tickets[i].Recipe[1]) {
				return errors.New("Call a legitimate ingredient from your ticket")
			}
			for _, c := range s.calls {
				if c.Player == player && c.Ingredient == a.Choice {
					return errors.New("You already called that ingredient")
				}
			}
			s.calls = append(s.calls, serviceCall{s.tickets[i].Guest, player, a.Choice})
			return nil
		case "dispatch":
			if a.Choice != "" || len(a.Choices) > 2 {
				return errors.New("Send at most two portions")
			}
			chosen := []serviceDelivery{}
			seen := map[string]bool{}
			for _, move := range a.Choices {
				pieces := strings.Split(move, ":")
				if len(pieces) != 2 || seen[pieces[0]] {
					return errors.New("Invalid or repeated portion")
				}
				target, err := strconv.Atoi(pieces[1])
				if err != nil || target < 0 || target >= len(s.players) || strconv.Itoa(target) != pieces[1] {
					return errors.New("Choose a valid chef station")
				}
				var found *serviceSupply
				for j := range s.supplies[i] {
					if s.supplies[i][j].ID == pieces[0] {
						found = &s.supplies[i][j]
						break
					}
				}
				if found == nil {
					return errors.New("That portion is not in your pantry")
				}
				seen[pieces[0]] = true
				chosen = append(chosen, serviceDelivery{found.ID, found.Ingredient, player, s.players[target]})
			}
			s.dispatch[player] = chosen
			return nil
		}
	case "plate":
		if a.Kind != "plate" || a.Choice != "" || len(a.Choices) > 2 {
			return errors.New("Plate up to two delivered portions")
		}
		if _, ok := s.plates[player]; ok {
			return errors.New("Plate already served")
		}
		delivery := s.deliveriesFor(player)
		seen := map[string]bool{}
		for _, id := range a.Choices {
			if seen[id] {
				return errors.New("A portion can only be plated once")
			}
			found := false
			for _, item := range delivery {
				if item.ID == id {
					found = true
					break
				}
			}
			if !found {
				return errors.New("Only plate items delivered to your counter")
			}
			seen[id] = true
		}
		s.plates[player] = append([]string{}, a.Choices...)
		return nil
	}
	return errors.New("Unknown service action")
}

func (s *roomService) Ready() bool {
	if s.phase != "playing" {
		return false
	}
	if s.stage == "dispatch" {
		return len(s.dispatch) == len(s.players)
	}
	return len(s.plates) == len(s.players)
}

func (s *roomService) Advance() {
	switch {
	case s.phase == "playing" && s.stage == "dispatch":
		s.stage = "plate"
	case s.phase == "playing" && s.stage == "plate":
		s.results = []serviceResult{}
		teamCorrect := 0
		for i, p := range s.players {
			delivered := s.deliveriesFor(p)
			plate := []string{}
			for _, id := range s.plates[p] {
				for _, item := range delivered {
					if item.ID == id {
						plate = append(plate, item.Ingredient)
						break
					}
				}
			}
			r := s.tickets[i].Recipe
			correct := len(plate) == 2 && ((plate[0] == r[0] && plate[1] == r[1]) || (plate[0] == r[1] && plate[1] == r[0]))
			waste := len(delivered)
			if correct {
				waste -= 2
				teamCorrect++
			}
			s.totalWaste += waste
			points := 0
			if correct {
				points += 70
			}
			s.results = append(s.results, serviceResult{p, s.tickets[i], plate, len(delivered), waste, correct, points})
		}
		s.totalCorrect += teamCorrect
		// Award shared service points for every correct plate; an additional
		// individual bonus rewards the chef who successfully plated it.
		for i, r := range s.results {
			r.Points += 30 * teamCorrect / len(s.players)
			s.scores[r.Player] += r.Points
			s.results[i] = r
		}
		s.stage, s.phase = "results", "reveal"
	case s.phase == "reveal":
		if s.round == s.total {
			s.phase = "done"
			return
		}
		s.round++
		s.startWave()
	}
}

func (s *roomService) Snapshot(viewer string) Snapshot {
	d := map[string]any{
		"stage": s.stage, "players": append([]string(nil), s.players...),
		"calls": append([]serviceCall{}, s.calls...), "total_correct": s.totalCorrect, "total_waste": s.totalWaste,
	}
	stations := []string{}
	guests := []string{}
	for _, t := range s.tickets {
		stations = append(stations, t.Station)
		guests = append(guests, t.Guest)
	}
	d["stations"], d["guests"] = stations, guests
	locked := []string{}
	for _, p := range s.players {
		if s.stage == "dispatch" {
			if _, ok := s.dispatch[p]; ok {
				locked = append(locked, p)
			}
		}
		if s.stage == "plate" {
			if _, ok := s.plates[p]; ok {
				locked = append(locked, p)
			}
		}
	}
	if i, ok := s.index[viewer]; ok {
		d["ticket"] = s.tickets[i]
		if s.stage == "dispatch" {
			d["supply"] = append([]serviceSupply{}, s.supplies[i]...)
			if sent, ok := s.dispatch[viewer]; ok {
				d["sent"] = append([]serviceDelivery{}, sent...)
			}
		}
		if s.stage == "plate" {
			d["deliveries"] = s.deliveriesFor(viewer)
			if plate, ok := s.plates[viewer]; ok {
				d["my_plate"] = append([]string{}, plate...)
			}
		}
	}
	if s.phase != "playing" {
		d["results"] = append([]serviceResult{}, s.results...)
	}
	score := map[string]int{}
	for _, p := range s.players {
		score[p] = s.scores[p]
	}
	return Snapshot{Round: s.round, Total: s.total, Phase: s.phase, Title: "Room Service", Instruction: "Call your ingredients, send two portions to the right chefs, and plate your guest’s exact order.", Scores: score, Locked: locked, Data: d}
}

func (s *roomService) Duration() time.Duration {
	if s.phase == "done" {
		return 0
	}
	if s.phase == "reveal" {
		return 12 * time.Second
	}
	if s.stage == "dispatch" {
		return 45 * time.Second
	}
	return 25 * time.Second
}
