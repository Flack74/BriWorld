package party

import (
	"fmt"
	"math/rand"
	"sort"
	"strings"
	"time"
)

const passportRounds = 5
const passportBudget = 10
const passportGoalPoints = 3

type marketCountry struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Region  string `json:"region"`
	Coastal bool   `json:"coastal"`
	Cost    int    `json:"cost"`
}

type marketContract struct {
	Region  string   `json:"region"`
	Coastal bool     `json:"coastal"`
	Goals   []string `json:"goals"`
}

type marketChoice struct {
	Primary  string `json:"primary"`
	Backup   string `json:"backup,omitempty"`
	Priority int    `json:"priority"`
	Passed   bool   `json:"passed"`
}

type marketAward struct {
	Player   string         `json:"player"`
	Country  *marketCountry `json:"country,omitempty"`
	Primary  string         `json:"primary,omitempty"`
	Backup   string         `json:"backup,omitempty"`
	Priority int            `json:"priority"`
	Spent    int            `json:"spent"`
	Method   string         `json:"method"` // primary, backup, reserve, pass, timeout, unavailable
}

type marketPlayer struct {
	budget     int
	contract   marketContract
	collection []marketCountry
}
type passportMarket struct {
	players []string
	states  map[string]*marketPlayer
	markets [][]marketCountry
	round   int
	phase   string
	choices map[string]marketChoice
	awards  []marketAward
}

// This fixed card catalog has broad, explicit geography tags; no mutable
// external services, image rights, contested borders or commercial data.
func passportDecks() [][]marketCountry {
	return [][]marketCountry{
		{
			{ID: "PT", Name: "Portugal", Region: "Europe", Coastal: true}, {ID: "AT", Name: "Austria", Region: "Europe"},
			{ID: "CH", Name: "Switzerland", Region: "Europe"}, {ID: "NO", Name: "Norway", Region: "Europe", Coastal: true},
			{ID: "PL", Name: "Poland", Region: "Europe", Coastal: true}, {ID: "CZ", Name: "Czechia", Region: "Europe"},
			{ID: "HU", Name: "Hungary", Region: "Europe"}, {ID: "ES", Name: "Spain", Region: "Europe", Coastal: true},
		}, {
			{ID: "NP", Name: "Nepal", Region: "Asia"}, {ID: "JP", Name: "Japan", Region: "Asia", Coastal: true},
			{ID: "TH", Name: "Thailand", Region: "Asia", Coastal: true}, {ID: "BT", Name: "Bhutan", Region: "Asia"},
			{ID: "LA", Name: "Laos", Region: "Asia"}, {ID: "VN", Name: "Vietnam", Region: "Asia", Coastal: true},
			{ID: "MN", Name: "Mongolia", Region: "Asia"}, {ID: "ID", Name: "Indonesia", Region: "Asia", Coastal: true},
		}, {
			{ID: "KE", Name: "Kenya", Region: "Africa", Coastal: true}, {ID: "ZM", Name: "Zambia", Region: "Africa"},
			{ID: "GH", Name: "Ghana", Region: "Africa", Coastal: true}, {ID: "BW", Name: "Botswana", Region: "Africa"},
			{ID: "MA", Name: "Morocco", Region: "Africa", Coastal: true}, {ID: "RW", Name: "Rwanda", Region: "Africa"},
			{ID: "SN", Name: "Senegal", Region: "Africa", Coastal: true}, {ID: "UG", Name: "Uganda", Region: "Africa"},
		}, {
			{ID: "CA", Name: "Canada", Region: "North America", Coastal: true}, {ID: "MX", Name: "Mexico", Region: "North America", Coastal: true},
			{ID: "CR", Name: "Costa Rica", Region: "North America", Coastal: true}, {ID: "PA", Name: "Panama", Region: "North America", Coastal: true},
			{ID: "BZ", Name: "Belize", Region: "North America", Coastal: true}, {ID: "JM", Name: "Jamaica", Region: "North America", Coastal: true},
			{ID: "CU", Name: "Cuba", Region: "North America", Coastal: true}, {ID: "GT", Name: "Guatemala", Region: "North America", Coastal: true},
		}, {
			{ID: "CL", Name: "Chile", Region: "South America", Coastal: true}, {ID: "BO", Name: "Bolivia", Region: "South America"},
			{ID: "PE", Name: "Peru", Region: "South America", Coastal: true}, {ID: "PY", Name: "Paraguay", Region: "South America"},
			{ID: "CO", Name: "Colombia", Region: "South America", Coastal: true}, {ID: "UY", Name: "Uruguay", Region: "South America", Coastal: true},
			{ID: "EC", Name: "Ecuador", Region: "South America", Coastal: true}, {ID: "AR", Name: "Argentina", Region: "South America", Coastal: true},
		}, {
			{ID: "AU", Name: "Australia", Region: "Oceania", Coastal: true}, {ID: "NZ", Name: "New Zealand", Region: "Oceania", Coastal: true},
			{ID: "FJ", Name: "Fiji", Region: "Oceania", Coastal: true}, {ID: "WS", Name: "Samoa", Region: "Oceania", Coastal: true},
			{ID: "TO", Name: "Tonga", Region: "Oceania", Coastal: true}, {ID: "PG", Name: "Papua New Guinea", Region: "Oceania", Coastal: true},
			{ID: "VU", Name: "Vanuatu", Region: "Oceania", Coastal: true}, {ID: "SB", Name: "Solomon Islands", Region: "Oceania", Coastal: true},
		},
	}
}

func marketGoals(region string, coastal bool) marketContract {
	terrain := "landlocked"
	if coastal {
		terrain = "coastal"
	}
	return marketContract{Region: region, Coastal: coastal, Goals: []string{
		"Collect 2 countries from " + region,
		"Collect 2 " + terrain + " countries",
		"Visit at least 3 continents/regions",
	}}
}

func marketProgress(contract marketContract, cards []marketCountry) []bool {
	target, terrain := 0, 0
	regions := map[string]bool{}
	for _, c := range cards {
		if c.Region == contract.Region {
			target++
		}
		if c.Coastal == contract.Coastal {
			terrain++
		}
		regions[c.Region] = true
	}
	return []bool{target >= 2, terrain >= 2, len(regions) >= 3}
}

func marketContractBonus(contract marketContract, cards []marketCountry) int {
	bonus := 0
	for _, satisfied := range marketProgress(contract, cards) {
		if satisfied {
			bonus += passportGoalPoints
		}
	}
	return bonus
}

// At most 6^5 possibilities, never called during a round. Ensuring every
// assigned contract has a full solution with the non-monetary travel budget
// protects solo players against unfair seeds.
func marketContractPossible(contract marketContract, markets [][]marketCountry, cards []marketCountry, budget int, round int) bool {
	if round == len(markets) {
		return marketContractBonus(contract, cards) == 3*passportGoalPoints
	}
	for _, c := range markets[round] {
		if c.Cost <= budget && marketContractPossible(contract, markets, append(cards, c), budget-c.Cost, round+1) {
			return true
		}
	}
	return false
}

func NewPassportMarket(players []string, seed int64) (Engine, error) {
	if len(players) < 1 || len(players) > 6 {
		return nil, fmt.Errorf("Passport Market supports 1–6 players")
	}
	seen := map[string]bool{}
	for _, p := range players {
		if strings.TrimSpace(p) == "" || seen[p] {
			return nil, fmt.Errorf("invalid or duplicate player")
		}
		seen[p] = true
	}
	rng := rand.New(rand.NewSource(seed))
	decks := passportDecks()
	for i := range decks {
		rng.Shuffle(len(decks[i]), func(a, b int) { decks[i][a], decks[i][b] = decks[i][b], decks[i][a] })
	}
	markets := make([][]marketCountry, passportRounds)
	for r := 0; r < passportRounds; r++ {
		costs := []int{1, 1, 2, 2, 3, 3}
		rng.Shuffle(len(costs), func(i, j int) { costs[i], costs[j] = costs[j], costs[i] })
		for d := range decks {
			card := decks[d][r]
			card.Cost = costs[d]
			markets[r] = append(markets[r], card)
		}
		rng.Shuffle(len(markets[r]), func(a, b int) { markets[r][a], markets[r][b] = markets[r][b], markets[r][a] })
	}
	contracts := []marketContract{}
	for _, deck := range decks {
		for _, coastal := range []bool{true, false} {
			c := marketGoals(deck[0].Region, coastal)
			if marketContractPossible(c, markets, nil, passportBudget, 0) {
				contracts = append(contracts, c)
			}
		}
	}
	if len(contracts) == 0 {
		return nil, fmt.Errorf("unsolvable Passport Market seed")
	}
	rng.Shuffle(len(contracts), func(i, j int) { contracts[i], contracts[j] = contracts[j], contracts[i] })
	e := &passportMarket{
		players: append([]string(nil), players...), states: map[string]*marketPlayer{}, markets: markets, phase: "playing",
		choices: map[string]marketChoice{}, awards: []marketAward{},
	}
	for i, p := range e.players {
		e.states[p] = &marketPlayer{budget: passportBudget, contract: contracts[i%len(contracts)], collection: []marketCountry{}}
	}
	return e, nil
}

func (e *passportMarket) findCard(id string) (marketCountry, bool) {
	for _, c := range e.markets[e.round] {
		if c.ID == id {
			return c, true
		}
	}
	return marketCountry{}, false
}

func (e *passportMarket) Snapshot(viewer string) Snapshot {
	scores := map[string]int{}
	locked := []string{}
	budgets := map[string]int{}
	collections := map[string][]marketCountry{}
	for _, p := range e.players {
		s := e.states[p]
		scores[p] = len(s.collection)
		if e.phase == "done" {
			scores[p] += marketContractBonus(s.contract, s.collection)
		}
		budgets[p] = s.budget
		collections[p] = append([]marketCountry{}, s.collection...)
		if _, ok := e.choices[p]; ok {
			locked = append(locked, p)
		}
	}
	data := map[string]any{
		"cards":   append([]marketCountry{}, e.markets[e.round]...),
		"budgets": budgets, "collections": collections,
		"maxPriority": 2, "tiePriority": e.players[e.round%len(e.players)],
		"solo": len(e.players) == 1, "soloTarget": 13,
	}
	if s, ok := e.states[viewer]; ok {
		c := s.contract
		c.Goals = append([]string{}, c.Goals...)
		data["contract"] = c
		data["progress"] = marketProgress(c, s.collection)
		if choice, locked := e.choices[viewer]; locked {
			data["yourChoice"] = choice
		}
	}
	if e.phase != "playing" {
		awards := []marketAward{}
		for _, award := range e.awards {
			if award.Country != nil {
				country := *award.Country
				award.Country = &country
			}
			awards = append(awards, award)
		}
		data["awards"] = awards
	}
	if e.phase == "done" {
		contracts := map[string]marketContract{}
		progress := map[string][]bool{}
		winners := []string{}
		best := -1
		for _, p := range e.players {
			s := e.states[p]
			c := s.contract
			c.Goals = append([]string{}, c.Goals...)
			contracts[p] = c
			progress[p] = marketProgress(c, s.collection)
			if scores[p] > best {
				best = scores[p]
				winners = []string{p}
			} else if scores[p] == best {
				winners = append(winners, p)
			}
		}
		data["contracts"] = contracts
		data["contractProgress"] = progress
		if len(e.players) == 1 {
			won := scores[e.players[0]] >= 13
			data["won"] = won
			if won {
				data["winners"] = winners
			} else {
				data["winners"] = []string{}
			}
		} else {
			data["winners"] = winners
		}
	}
	return Snapshot{
		Round: e.round + 1, Total: passportRounds, Phase: e.phase, Title: "Passport Market",
		Instruction: "Collect countries to fulfil your secret contract. Spend travel points to book cards; optionally spend priority to win a contested reservation.",
		Scores:      scores, Locked: locked, Data: data,
	}
}

func (e *passportMarket) Act(player string, a Action) error {
	s, ok := e.states[player]
	if !ok {
		return fmt.Errorf("not a market participant")
	}
	if e.phase != "playing" {
		return fmt.Errorf("market is closed")
	}
	if _, ok := e.choices[player]; ok {
		return fmt.Errorf("choice already locked")
	}
	if a.Text != "" {
		return fmt.Errorf("invalid market action payload")
	}
	if a.Kind == "pass" {
		if a.Choice != "" || a.Number != 0 || len(a.Choices) > 0 {
			return fmt.Errorf("invalid pass")
		}
		e.choices[player] = marketChoice{Passed: true}
		return nil
	}
	if a.Kind != "reserve" {
		return fmt.Errorf("invalid Passport Market action")
	}
	if a.Number < 0 || a.Number > 2 || (len(e.players) == 1 && a.Number != 0) {
		return fmt.Errorf("invalid reservation priority")
	}
	c, ok := e.findCard(a.Choice)
	if !ok {
		return fmt.Errorf("unknown country card")
	}
	if c.Cost+a.Number > s.budget {
		return fmt.Errorf("not enough travel points")
	}
	backup := ""
	if len(a.Choices) > 1 {
		return fmt.Errorf("choose at most one backup")
	}
	if len(a.Choices) == 1 {
		b, ok := e.findCard(a.Choices[0])
		if !ok || b.ID == a.Choice || b.Cost > s.budget {
			return fmt.Errorf("invalid backup card")
		}
		backup = b.ID
	}
	e.choices[player] = marketChoice{Primary: a.Choice, Backup: backup, Priority: a.Number}
	return nil
}

func (e *passportMarket) Ready() bool {
	return e.phase == "playing" && len(e.choices) == len(e.players)
}

func (e *passportMarket) Advance() {
	switch e.phase {
	case "playing":
		type ranked struct {
			name   string
			rank   int
			choice marketChoice
		}
		order := []ranked{}
		for i, p := range e.players {
			if c, ok := e.choices[p]; ok && !c.Passed {
				order = append(order, ranked{p, (i - e.round%len(e.players) + len(e.players)) % len(e.players), c})
			}
		}
		sort.SliceStable(order, func(i, j int) bool {
			if order[i].choice.Priority != order[j].choice.Priority {
				return order[i].choice.Priority > order[j].choice.Priority
			}
			return order[i].rank < order[j].rank
		})
		taken := map[string]bool{}
		results := map[string]marketAward{}
		// Primary claims first: priority only resolves contested primaries.
		// This ensures a fallback cannot steal someone else's primary.
		for _, entry := range order {
			c, ok := e.findCard(entry.choice.Primary)
			s := e.states[entry.name]
			if ok && !taken[c.ID] && c.Cost+entry.choice.Priority <= s.budget {
				taken[c.ID] = true
				card := c
				spent := c.Cost + entry.choice.Priority
				s.budget -= spent
				s.collection = append(s.collection, c)
				results[entry.name] = marketAward{Player: entry.name, Country: &card, Primary: entry.choice.Primary, Backup: entry.choice.Backup, Priority: entry.choice.Priority, Spent: spent, Method: "primary"}
			}
		}
		// A lower-priority collision can still book its explicit backup.
		for _, entry := range order {
			if _, ok := results[entry.name]; ok {
				continue
			}
			c, ok := e.findCard(entry.choice.Backup)
			s := e.states[entry.name]
			if ok && !taken[c.ID] && c.Cost <= s.budget {
				taken[c.ID] = true
				card := c
				s.budget -= c.Cost
				s.collection = append(s.collection, c)
				results[entry.name] = marketAward{Player: entry.name, Country: &card, Primary: entry.choice.Primary, Backup: entry.choice.Backup, Priority: entry.choice.Priority, Spent: c.Cost, Method: "backup"}
			}
		}
		// Otherwise the server chooses the lowest-cost affordable reserve.
		// No bid is charged on fallback. An explicit pass or timeout does
		// not spend anything on the player's behalf.
		for _, entry := range order {
			if _, ok := results[entry.name]; ok {
				continue
			}
			s := e.states[entry.name]
			a := marketAward{Player: entry.name, Primary: entry.choice.Primary, Backup: entry.choice.Backup, Priority: entry.choice.Priority, Method: "unavailable"}
			var reserve *marketCountry
			for _, c := range e.markets[e.round] {
				if taken[c.ID] || c.Cost > s.budget {
					continue
				}
				if reserve == nil || c.Cost < reserve.Cost || (c.Cost == reserve.Cost && c.ID < reserve.ID) {
					card := c
					reserve = &card
				}
			}
			if reserve != nil {
				taken[reserve.ID] = true
				s.budget -= reserve.Cost
				s.collection = append(s.collection, *reserve)
				a.Country = reserve
				a.Spent = reserve.Cost
				a.Method = "reserve"
			}
			results[entry.name] = a
		}
		e.awards = []marketAward{}
		for _, p := range e.players {
			r, ok := results[p]
			if !ok {
				r = marketAward{Player: p, Method: "timeout"}
				if c, ok := e.choices[p]; ok && c.Passed {
					r.Method = "pass"
				}
			}
			e.awards = append(e.awards, r)
		}
		e.phase = "reveal"
	case "reveal":
		if e.round+1 == len(e.markets) {
			e.phase = "done"
			return
		}
		e.round++
		e.choices = map[string]marketChoice{}
		e.awards = []marketAward{}
		e.phase = "playing"
	}
}

func (e *passportMarket) Duration() time.Duration {
	switch e.phase {
	case "playing":
		return 60 * time.Second
	case "reveal":
		return 9 * time.Second
	default:
		return 0
	}
}
