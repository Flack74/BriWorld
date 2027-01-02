package party

import (
	"errors"
	"fmt"
	"math/rand"
	"sort"
	"strconv"
	"strings"
	"time"
)

var serviceIngredients = []string{"tomato", "cheese", "bread", "egg", "mushroom", "rice", "avocado", "carrot", "spinach", "pepper", "apple", "berry"}
var serviceGuests = []string{"Pip the fox", "Momo the cat", "Biscuit the bear", "Dot the owl", "Fern the rabbit", "Noodle the otter", "Kiwi the frog", "Marshmallow the panda", "Saffron the mouse", "Pickles the turtle", "Mitten the lynx", "Waffle the alpaca", "Toast the hedgehog", "Poppy the parrot", "Mango the monkey", "Bramble the badger", "Bean the beaver", "Peaches the pig", "Sundae the seal", "Sunny the duck", "Bubbles the dolphin", "Roo the kangaroo", "Fig the squirrel", "Puddle the penguin", "Sprout the deer", "Penny the raccoon", "Pesto the gecko", "Muffin the sheep", "Taco the tapir", "Chai the goat", "Pebble the koala", "Cocoa the capybara"}
var serviceStations = []string{"Pantry", "Grill", "Garden", "Bakery", "Prep", "Market", "Garnish", "Cold station"}

type serviceTicket struct {
	Guest   string   `json:"guest"`
	Dish    string   `json:"dish"`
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

type serviceCoverage struct {
	Player     string `json:"player"`
	Ingredient string `json:"ingredient"`
	Covered    int    `json:"covered"`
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
	players                               []string
	index                                 map[string]int
	rng                                   *rand.Rand
	waves                                 []serviceWave
	pairOrder, tripleOrder, guestOrder    []int
	pairCursor, tripleCursor, guestCursor int
	round, total                          int
	phase, stage                          string
	scores                                map[string]int
	tickets                               []serviceTicket
	supplies                              [][]serviceSupply
	calls                                 []serviceCall
	dispatch                              map[string][]serviceDelivery
	plates                                map[string][]string
	results                               []serviceResult
	totalCorrect, totalWaste              int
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
	// Unique dishes and guests across the full four-wave match.
	s.pairOrder = s.rng.Perm(len(servicePairMenu))
	s.tripleOrder = s.rng.Perm(len(serviceTripleMenu))
	s.guestOrder = s.rng.Perm(len(serviceGuests))
	for _, pool := range [][]serviceWave{serviceOpeningWaves, serviceMidWaves, serviceDinnerWaves, serviceFinalWaves} {
		s.waves = append(s.waves, pool[s.rng.Intn(len(pool))])
	}
	s.startWave()
	return s, nil
}

// Each recipe slot is distributed by a bijective chef permutation, so each
// pantry receives exactly k legitimate portions and every station gets all k
// ingredients if the crew coordinates. Each wave anchors one portion at home and at least one away, with
// independently shuffled rotations over a randomized roster. This prevents
// the two-player version becoming a trivial "send everything to teammate". Decoys cannot equal any
// legitimate ingredient in the supplying pantry.
func (s *roomService) startWave() {
	n := len(s.players)
	wave := s.waves[s.round-1]
	k := wave.Portions
	s.stage, s.phase = "dispatch", "playing"
	s.tickets = make([]serviceTicket, n)
	s.supplies = make([][]serviceSupply, n)
	s.calls = []serviceCall{}
	s.dispatch = map[string][]serviceDelivery{}
	s.plates = map[string][]string{}
	s.results = nil
	for i := range s.players {
		var recipe serviceRecipe
		if k == 2 {
			recipe = servicePairMenu[s.pairOrder[s.pairCursor]]
			s.pairCursor++
		} else {
			recipe = serviceTripleMenu[s.tripleOrder[s.tripleCursor]]
			s.tripleCursor++
		}
		guest := serviceGuests[s.guestOrder[s.guestCursor]]
		s.guestCursor++
		ingredients := append([]string(nil), recipe.Ingredients...)
		s.rng.Shuffle(len(ingredients), func(a, b int) { ingredients[a], ingredients[b] = ingredients[b], ingredients[a] })
		s.tickets[i] = serviceTicket{Guest: guest, Dish: recipe.Name, Station: serviceStations[(i+s.round-1)%len(serviceStations)], Recipe: ingredients}
	}
	assigned := make([][]string, n)
	roster := s.rng.Perm(n)
	homeSlot := s.rng.Intn(k)
	awaySlot := (homeSlot + 1 + s.rng.Intn(k-1)) % k
	for slot := 0; slot < k; slot++ {
		// Reserve both a local and an away portion; any remaining recipe
		// slot can be local or away, chosen independently.
		shift := s.rng.Intn(n)
		if slot == homeSlot {
			shift = 0
		} else if slot == awaySlot {
			shift = 1 + s.rng.Intn(n-1)
		}
		for i, p := range roster {
			source := roster[(i+shift)%n]
			assigned[source] = append(assigned[source], s.tickets[p].Recipe[slot])
		}
	}
	for i, legitimate := range assigned {
		items := append([]string(nil), legitimate...)
		for len(items) < k+wave.Decoys {
			candidate := serviceIngredients[s.rng.Intn(len(serviceIngredients))]
			if !serviceHas(items, candidate) {
				items = append(items, candidate)
			}
		}
		s.rng.Shuffle(len(items), func(a, b int) { items[a], items[b] = items[b], items[a] })
		for j, name := range items {
			s.supplies[i] = append(s.supplies[i], serviceSupply{fmt.Sprintf("%d-%d", i, j), name})
		}
	}
}
func serviceHas(items []string, ingredient string) bool {
	for _, x := range items {
		if x == ingredient {
			return true
		}
	}
	return false
}
func serviceRecipeMatches(plate, recipe []string) bool {
	if len(plate) != len(recipe) {
		return false
	}
	a, b := append([]string(nil), plate...), append([]string(nil), recipe...)
	sort.Strings(a)
	sort.Strings(b)
	for i, v := range a {
		if b[i] != v {
			return false
		}
	}
	return true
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
			if len(a.Choices) != 0 || !serviceHas(s.tickets[i].Recipe, a.Choice) {
				return errors.New("Call a legitimate ingredient from your ticket")
			}
			for _, c := range s.calls {
				if c.Player == player && c.Ingredient == a.Choice {
					return errors.New("You already called that ingredient")
				}
			}
			s.calls = append(s.calls, serviceCall{s.tickets[i].Guest, player, a.Choice})
			return nil
		case "call_all":
			if a.Choice != "" || len(a.Choices) != 0 {
				return errors.New("Call your ticket without extra fields")
			}
			added := 0
			for _, ingredient := range s.tickets[i].Recipe {
				already := false
				for _, c := range s.calls {
					if c.Player == player && c.Ingredient == ingredient {
						already = true
						break
					}
				}
				if !already {
					s.calls = append(s.calls, serviceCall{s.tickets[i].Guest, player, ingredient})
					added++
				}
			}
			if added == 0 {
				return errors.New("Your ticket is already called")
			}
			return nil
		case "dispatch":
			if a.Choice != "" || len(a.Choices) > s.waves[s.round-1].Portions {
				return errors.New("Too many portions sent")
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
		if a.Kind != "plate" || a.Choice != "" || len(a.Choices) > len(s.tickets[i].Recipe) {
			return errors.New("Too many portions plated")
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
			correct := serviceRecipeMatches(plate, r)
			waste := len(delivered)
			if correct {
				waste -= len(r)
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
			if len(s.dispatch[r.Player]) > 0 || len(s.plates[r.Player]) > 0 {
				r.Points += 30 * teamCorrect / len(s.players)
			}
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
		"stage": s.stage, "wave_name": s.waves[s.round-1].Name, "wave_detail": s.waves[s.round-1].Detail, "portion_count": s.waves[s.round-1].Portions, "players": append([]string(nil), s.players...),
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
	if s.stage == "dispatch" {
		// One pass over the bounded committed trays per per-viewer snapshot.
		// Avoid materializing a delivery slice for every called ingredient.
		type coverageKey struct{ player, ingredient string }
		counts := make(map[coverageKey]int, len(s.calls))
		for _, tray := range s.dispatch {
			for _, item := range tray {
				counts[coverageKey{item.To, item.Ingredient}]++
			}
		}
		coverage := make([]serviceCoverage, 0, len(s.calls))
		for _, call := range s.calls {
			coverage = append(coverage, serviceCoverage{call.Player, call.Ingredient, counts[coverageKey{call.Player, call.Ingredient}]})
		}
		d["coverage"] = coverage
	}
	if s.phase != "playing" {
		d["results"] = append([]serviceResult{}, s.results...)
	}
	score := map[string]int{}
	for _, p := range s.players {
		score[p] = s.scores[p]
	}
	return Snapshot{Round: s.round, Total: s.total, Phase: s.phase, Title: "Room Service", Instruction: "Call your ingredients, send the requested number of portions to the right chefs, and plate your guest’s exact order.", Scores: score, Locked: locked, Data: d}
}

func (s *roomService) Duration() time.Duration {
	if s.phase == "done" {
		return 0
	}
	if s.phase == "reveal" {
		return 12 * time.Second
	}
	if s.stage == "dispatch" {
		return time.Duration(45+(s.waves[s.round-1].Portions-2)*15+s.waves[s.round-1].Decoys*3) * time.Second
	}
	return time.Duration(25+(s.waves[s.round-1].Portions-2)*10) * time.Second
}
