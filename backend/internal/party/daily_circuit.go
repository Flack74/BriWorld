package party

import (
	"errors"
	"fmt"
	"math/rand"
	"time"
)

// Daily Circuit is a deterministic, solo, three-stage challenge. All questions
// are curated factual geography items; the answer key never enters a playing
// snapshot. Coordinate clues use deliberately approximate capital locations.
type dailyFlag struct {
	Pattern     string   `json:"pattern"`
	Colors      []string `json:"colors"`
	Description string   `json:"description"`
}

type dailyLocation struct {
	Lat  float64 `json:"lat"`
	Lon  float64 `json:"lon"`
	Hint string  `json:"hint"`
}

type dailyQuestion struct {
	kind, prompt, answer, explanation string
	options                           []string
	flag                              *dailyFlag
	location                          *dailyLocation
}

func flagQuestion(answer, explanation, pattern, description string, colors, options []string) dailyQuestion {
	return dailyQuestion{
		kind: "flag", prompt: "Which country uses this flag?", answer: answer,
		explanation: explanation, options: options,
		flag: &dailyFlag{Pattern: pattern, Colors: colors, Description: description},
	}
}

var dailyFlagQuestions = []dailyQuestion{
	flagQuestion("France", "The French tricolour has vertical blue, white and red bands.", "vertical", "Three equal vertical bands: blue, white, red.", []string{"#0055A4", "#FFFFFF", "#EF4135"}, []string{"France", "Italy", "Netherlands", "Ireland"}),
	flagQuestion("Italy", "Italy's tricolour is green, white and red in vertical bands.", "vertical", "Three equal vertical bands: green, white, red.", []string{"#008C45", "#FFFFFF", "#CD212A"}, []string{"Hungary", "Italy", "France", "Ireland"}),
	flagQuestion("Ireland", "Ireland's flag is green, white and orange, from the hoist.", "vertical", "Three vertical bands: green, white, orange.", []string{"#169B62", "#FFFFFF", "#FF883E"}, []string{"Côte d'Ivoire", "Ireland", "Nigeria", "Italy"}),
	flagQuestion("Nigeria", "Nigeria's flag has green bands at the sides and white in the centre.", "vertical", "Three vertical bands: green, white, green.", []string{"#008753", "#FFFFFF", "#008753"}, []string{"Pakistan", "Nigeria", "Ireland", "Italy"}),
	flagQuestion("Netherlands", "The Netherlands uses horizontal red, white and blue bands.", "horizontal", "Three horizontal bands: red, white, blue.", []string{"#AE1C28", "#FFFFFF", "#21468B"}, []string{"France", "Luxembourg", "Netherlands", "Russia"}),
	flagQuestion("Germany", "Germany's tricolour has horizontal black, red and gold bands.", "horizontal", "Three horizontal bands: black, red, gold.", []string{"#151515", "#DD0000", "#FFCE00"}, []string{"Germany", "Belgium", "Austria", "Spain"}),
	flagQuestion("Hungary", "Hungary's flag has horizontal red, white and green bands.", "horizontal", "Three horizontal bands: red, white, green.", []string{"#CE2939", "#FFFFFF", "#477050"}, []string{"Italy", "Hungary", "Bulgaria", "Austria"}),
	flagQuestion("Poland", "Poland's two horizontal bands are white over red.", "horizontal", "Two horizontal bands: white above red.", []string{"#FFFFFF", "#DC143C"}, []string{"Poland", "Indonesia", "Austria", "Japan"}),
	flagQuestion("Ukraine", "Ukraine's national flag is blue over yellow.", "horizontal", "Two horizontal bands: blue above yellow.", []string{"#0057B7", "#FFD700"}, []string{"Sweden", "Ukraine", "Estonia", "Romania"}),
	flagQuestion("Japan", "Japan's flag features a red circle representing the sun on white.", "circle", "A red circle centered on a white field.", []string{"#FFFFFF", "#BC002D"}, []string{"Bangladesh", "Japan", "South Korea", "China"}),
	flagQuestion("Bangladesh", "Bangladesh has a red circle slightly toward the hoist on a green field.", "offset_circle", "A red circle slightly left of center on a dark green field.", []string{"#006A4E", "#F42A41"}, []string{"Japan", "Bangladesh", "Pakistan", "Nepal"}),
	flagQuestion("Sweden", "Sweden's flag features a gold Nordic cross on blue.", "cross", "A gold Nordic cross on a blue field.", []string{"#006AA7", "#FECC00"}, []string{"Finland", "Sweden", "Denmark", "Norway"}),
	flagQuestion("Finland", "Finland uses a blue Nordic cross on white.", "cross", "A blue Nordic cross on a white field.", []string{"#FFFFFF", "#003580"}, []string{"Sweden", "Finland", "Iceland", "Denmark"}),
	flagQuestion("Denmark", "Denmark's Dannebrog has a white Nordic cross on red.", "cross", "A white Nordic cross on a red field.", []string{"#C8102E", "#FFFFFF"}, []string{"Denmark", "Norway", "Switzerland", "Finland"}),
}

func locationQuestion(answer, explanation string, lat, lon float64, hint string, options []string) dailyQuestion {
	return dailyQuestion{
		kind: "map", prompt: "Which capital is closest to this map pin?", answer: answer,
		explanation: explanation, options: options,
		location: &dailyLocation{Lat: lat, Lon: lon, Hint: hint},
	}
}

var dailyLocationQuestions = []dailyQuestion{
	locationQuestion("Nairobi", "Nairobi is near 1° south and 37° east, in Kenya.", -1.3, 36.8, "East Africa", []string{"Accra", "Nairobi", "Dakar", "Tunis"}),
	locationQuestion("Tokyo", "Tokyo is near 36° north and 140° east, on Japan's Pacific coast.", 35.7, 139.7, "East Asia", []string{"Tokyo", "Beijing", "Seoul", "Ulaanbaatar"}),
	locationQuestion("Buenos Aires", "Buenos Aires sits near 35° south and 58° west, in Argentina.", -34.6, -58.4, "South America", []string{"Santiago", "Lima", "Buenos Aires", "Brasília"}),
	locationQuestion("Cairo", "Cairo lies near 30° north and 31° east, on the Nile in Egypt.", 30.0, 31.2, "Northern Africa", []string{"Tunis", "Cairo", "Rabat", "Algiers"}),
	locationQuestion("Lisbon", "Lisbon sits near 39° north and 9° west on Portugal's Atlantic coast.", 38.7, -9.1, "Europe", []string{"Rome", "Madrid", "Lisbon", "Athens"}),
	locationQuestion("Canberra", "Canberra is near 35° south and 149° east, in southeastern Australia.", -35.3, 149.1, "Oceania", []string{"Wellington", "Canberra", "Suva", "Port Moresby"}),
	locationQuestion("Ottawa", "Ottawa lies near 45° north and 76° west, in Canada.", 45.4, -75.7, "North America", []string{"Ottawa", "Mexico City", "Washington, D.C.", "Havana"}),
	locationQuestion("New Delhi", "New Delhi is near 29° north and 77° east, in northern India.", 28.6, 77.2, "South Asia", []string{"Kathmandu", "Dhaka", "New Delhi", "Islamabad"}),
	locationQuestion("Reykjavík", "Reykjavík is near 64° north and 22° west, in Iceland.", 64.1, -21.9, "Northern Atlantic", []string{"Dublin", "Oslo", "Reykjavík", "Helsinki"}),
	locationQuestion("Singapore", "Singapore lies close to the equator near 104° east.", 1.3, 103.8, "Southeast Asia", []string{"Bangkok", "Manila", "Hanoi", "Singapore"}),
	locationQuestion("Lima", "Lima lies near 12° south and 77° west, on Peru's Pacific coast.", -12.0, -77.0, "South America", []string{"Lima", "Quito", "Santiago", "Bogotá"}),
	locationQuestion("Stockholm", "Stockholm sits near 59° north and 18° east, on Sweden's east coast.", 59.3, 18.1, "Northern Europe", []string{"Oslo", "Copenhagen", "Stockholm", "Helsinki"}),
}

func deductionQuestion(prompt, answer, explanation string, options []string) dailyQuestion {
	return dailyQuestion{
		kind: "deduction", prompt: prompt, answer: answer, explanation: explanation, options: options,
	}
}

var dailyDeductionQuestions = []dailyQuestion{
	deductionQuestion("I'm landlocked, border both China and India, and my capital is Kathmandu. Who am I?", "Nepal", "Kathmandu is Nepal's capital; it shares land borders with China and India.", []string{"Bhutan", "Nepal", "Mongolia", "Bangladesh"}),
	deductionQuestion("My capital is Vienna. I'm landlocked and border both Germany and Italy.", "Austria", "Austria's capital is Vienna; it borders Germany and Italy.", []string{"Austria", "Switzerland", "Slovenia", "Czechia"}),
	deductionQuestion("My capital is Wellington. I consist mainly of two large islands in the southwestern Pacific.", "New Zealand", "New Zealand's North and South Islands are its two main islands; Wellington is its capital.", []string{"Australia", "New Zealand", "Fiji", "Papua New Guinea"}),
	deductionQuestion("I border exactly one other country on the Iberian Peninsula. My capital is Lisbon.", "Portugal", "Portugal shares its land border with Spain; Lisbon is its capital.", []string{"Spain", "Andorra", "Portugal", "France"}),
	deductionQuestion("The equator crosses me, and my capital is Quito. I have a Pacific coastline.", "Ecuador", "The equator crosses Ecuador, whose capital is Quito.", []string{"Colombia", "Peru", "Ecuador", "Brazil"}),
	deductionQuestion("My capital is Ulaanbaatar. I am landlocked between Russia and China.", "Mongolia", "Mongolia shares its only land borders with Russia and China.", []string{"Kazakhstan", "Mongolia", "Kyrgyzstan", "Nepal"}),
	deductionQuestion("My capital is Accra and I border Côte d'Ivoire, Burkina Faso and Togo.", "Ghana", "Ghana lies on the Gulf of Guinea between Côte d'Ivoire and Togo.", []string{"Senegal", "Ghana", "Benin", "Nigeria"}),
	deductionQuestion("I am an island country in the North Atlantic with Reykjavík as my capital.", "Iceland", "Reykjavík is Iceland's capital, on the southwestern coast.", []string{"Ireland", "Iceland", "Norway", "Denmark"}),
	deductionQuestion("My capital is Warsaw. I have a Baltic Sea coast and border Germany.", "Poland", "Poland has a Baltic coastline and its western border meets Germany.", []string{"Latvia", "Lithuania", "Poland", "Czechia"}),
	deductionQuestion("My capital is Bangkok and I border Myanmar, Laos, Cambodia and Malaysia.", "Thailand", "Thailand lies in mainland Southeast Asia, with Bangkok as its capital.", []string{"Vietnam", "Thailand", "Laos", "Myanmar"}),
	deductionQuestion("My capital is Santiago, and my country stretches along the Pacific coast of South America.", "Chile", "Chile extends along South America's southwestern Pacific coast.", []string{"Peru", "Chile", "Argentina", "Uruguay"}),
	deductionQuestion("My capital is Budapest and the Danube divides its historic Buda and Pest districts.", "Hungary", "The Danube runs through Budapest, Hungary's capital.", []string{"Austria", "Hungary", "Slovakia", "Romania"}),
}

type dailyResult struct {
	Kind     string `json:"kind"`
	Correct  bool   `json:"correct"`
	Points   int    `json:"points"`
	TimedOut bool   `json:"timed_out"`
}

type dailyCircuit struct {
	player    string
	seedID    string
	questions []dailyQuestion
	round     int
	phase     string
	selected  string
	score     int
	results   []dailyResult
}

func NewDailyCircuit(players []string, seed int64) (Engine, error) {
	if len(players) != 1 || players[0] == "" {
		return nil, errors.New("Atlas Daily Circuit is a solo challenge")
	}
	// A UTC Unix-seconds midnight seed yields the human-readable challenge
	// date. Tests and callers may use other deterministic seeds as well.
	id := fmt.Sprintf("%d", seed)
	day := time.Unix(seed, 0).UTC()
	if day.Year() >= 2000 && day.Year() <= 2200 {
		id = day.Format("2006-01-02")
	}
	rng := rand.New(rand.NewSource(seed))
	questions := make([]dailyQuestion, 0, 3)
	for _, pool := range [][]dailyQuestion{dailyFlagQuestions, dailyLocationQuestions, dailyDeductionQuestions} {
		q := pool[rng.Intn(len(pool))]
		q.options = append([]string(nil), q.options...)
		rng.Shuffle(len(q.options), func(i, j int) { q.options[i], q.options[j] = q.options[j], q.options[i] })
		questions = append(questions, q)
	}
	return &dailyCircuit{player: players[0], seedID: id, questions: questions, round: 1, phase: "playing"}, nil
}

func (d *dailyCircuit) Act(player string, a Action) error {
	if player != d.player {
		return errors.New("Only the player can answer this challenge")
	}
	if d.phase != "playing" || d.selected != "" {
		return errors.New("Answer already locked")
	}
	if a.Kind != "answer" || len(a.Choices) != 0 || a.Text != "" || a.Number != 0 {
		return errors.New("Choose one answer")
	}
	for _, option := range d.questions[d.round-1].options {
		if option == a.Choice {
			d.selected = option
			return nil
		}
	}
	return errors.New("Unknown answer choice")
}

func (d *dailyCircuit) Ready() bool {
	return d.phase == "playing" && d.selected != ""
}

func (d *dailyCircuit) Advance() {
	switch d.phase {
	case "playing":
		q := d.questions[d.round-1]
		correct := d.selected == q.answer
		points := 0
		if correct {
			points = 100
		}
		d.score += points
		d.results = append(d.results, dailyResult{
			Kind: q.kind, Correct: correct, Points: points, TimedOut: d.selected == "",
		})
		d.phase = "reveal"
	case "reveal":
		if d.round == len(d.questions) {
			d.phase = "done"
		} else {
			d.round++
			d.selected = ""
			d.phase = "playing"
		}
	}
}

func (d *dailyCircuit) Snapshot(viewer string) Snapshot {
	q := d.questions[d.round-1]
	data := map[string]any{
		"challenge_id": d.seedID, "kind": q.kind, "prompt": q.prompt,
		"options": append([]string(nil), q.options...),
		"results": append([]dailyResult{}, d.results...),
	}
	if q.flag != nil {
		flag := *q.flag
		flag.Colors = append([]string(nil), q.flag.Colors...)
		data["flag"] = flag
	}
	if q.location != nil {
		data["location"] = *q.location
	}
	if viewer == d.player && d.selected != "" {
		data["my_answer"] = d.selected
	}
	if d.phase == "reveal" || d.phase == "done" {
		data["correct_answer"] = q.answer
		data["explanation"] = q.explanation
	}
	locked := []string{}
	if d.selected != "" {
		locked = append(locked, d.player)
	}
	return Snapshot{
		Round: d.round, Total: len(d.questions), Phase: d.phase,
		Title:       "Atlas Daily Circuit",
		Instruction: "Three challenges, one shared daily seed. Earn 100 points for each correct answer.",
		Scores:      map[string]int{d.player: d.score}, Locked: locked, Data: data,
	}
}

func (d *dailyCircuit) Duration() time.Duration {
	switch d.phase {
	case "playing":
		return 45 * time.Second
	case "reveal":
		return 8 * time.Second
	default:
		return 0
	}
}
