package party

import "math/rand"

type hotelVariant struct{ Name, Tint string }

var hotelVariants = map[string][]hotelVariant{
	"lamp":    {{"Golden Lantern", "#f7c467"}, {"Violet Storm Lamp", "#ad9ae5"}, {"Seafoam Lantern", "#86cec0"}, {"Roseglass Lamp", "#ea9cad"}, {"Winter Lantern", "#b5d3ef"}, {"Coal Ember Lamp", "#d58a75"}},
	"tea":     {{"Mint Tea Tray", "#a5e4df"}, {"Blueberry Tea Set", "#93a8ed"}, {"Rosehip Tea Pot", "#e6a0bd"}, {"Honey Tea Service", "#edc885"}, {"Cloud Porcelain", "#cad8ec"}, {"Jasmine Tea Set", "#a9cc96"}},
	"bag":     {{"Travel Satchel", "#bf986f"}, {"Indigo Doctor's Bag", "#8c91cd"}, {"Rosewood Case", "#bf8c8c"}, {"Emerald Valise", "#91c9ad"}, {"Ivory Carryall", "#dfcfac"}, {"Maroon Trunk", "#b181ac"}},
	"key":     {{"Grand Key", "#f9ce7a"}, {"Silver Suite Key", "#c4d1e5"}, {"Copper Cellar Key", "#c98b6d"}, {"Jade Garden Key", "#89cab3"}, {"Amethyst Attic Key", "#c29be5"}, {"Pearl Tower Key", "#ebd5c5"}},
	"flowers": {{"Moonflowers", "#d6a0e8"}, {"Peach Peonies", "#edb596"}, {"Blue Hydrangeas", "#92b6ea"}, {"Mint Orchids", "#a7d6bd"}, {"Golden Daffodils", "#eacc80"}, {"Rose Camellias", "#df9aae"}},
	"clock":   {{"Carriage Clock", "#c88169"}, {"Indigo Cuckoo Clock", "#8997c7"}, {"Rose Marble Clock", "#d89aa8"}, {"Ivory Mantel Clock", "#dbcdb6"}, {"Jade Travel Clock", "#8ebca9"}, {"Lavender Alarm Clock", "#b9a1db"}},
	"parcel":  {{"Ribbon Parcel", "#abcabb"}, {"Violet Gift Box", "#b5a0df"}, {"Rose Post Parcel", "#e1a0b5"}, {"Sunset Package", "#e5b181"}, {"Iceblue Parcel", "#9fc4e8"}, {"Green Birthday Box", "#b1c99a"}},
	"bell":    {{"Desk Bell", "#e7bb64"}, {"Silver Dinner Bell", "#bdcce2"}, {"Copper Service Bell", "#d49a76"}, {"Jade Garden Bell", "#8fc5b3"}, {"Rose Reception Bell", "#dba0b1"}, {"Amethyst Night Bell", "#bdaddd"}},
}

type hotelTheme struct{ Title, Brief, Guest, Request, Alibi string }

var hotelThemes = []hotelTheme{
	{"Moonlight Gala", "The ballroom guests have arrived early.", "The gala guest", "The guest is waiting before the first dance.", "The ballroom attendance list clears %s."},
	{"The Midnight Express", "A late ghost train brings a rush of luggage and tea.", "The train traveler", "The traveler wants this delivered before departure.", "The porter register clears %s."},
	{"Winter Reception", "Snow has stranded unusual visitors in the lobby.", "The snowbound guest", "A warm welcome starts with the right delivery.", "The cloakroom log clears %s."},
	{"The Phantom Wedding", "The wedding party keeps floating through the wrong rooms.", "The wedding guest", "Deliver this before the spectral toast.", "The wedding photographs clear %s."},
	{"A Very Ghostly Birthday", "A hundred-year-old birthday cake has gone slightly translucent.", "The birthday host", "The host needs this before opening gifts.", "The birthday guestbook clears %s."},
	{"The Cursed Tea Party", "The tea has been brewing since 1896.", "The tea party guest", "Bring the requested item without disturbing the tea.", "The tea service register clears %s."},
	{"The Observatory Tour", "The rooftop astronomers are checking in after midnight.", "The stargazer", "Make the delivery before the moon changes.", "The telescope roster clears %s."},
	{"The Garden Festival", "The enchanted greenhouse is hosting a midnight festival.", "The gardener", "Bring this to the marked room for the garden tour.", "The greenhouse visitor log clears %s."},
	{"The Fogbound Ferry", "The last ferry passengers are spending the night.", "The ferry passenger", "Bring this while the passengers wait for sunrise.", "The ferry arrival register clears %s."},
	{"The Secret Society", "A very suspicious club booked every other suite.", "The society member", "Deliver the item to the marked meeting room.", "The meeting sign-in sheet clears %s."},
	{"The Grand Reopening", "The hotel has reopened after a century-long nap.", "The reopening guest", "The guest expects first-class delivery.", "The opening reception list clears %s."},
	{"The Clockwork Convention", "A room full of chronometer collectors has descended on the hotel.", "The clock collector", "Deliver the request before the next chime.", "The workshop register clears %s."},
}

// Select disjoint length-two and length-one paths. Empty cells budget is
// exactly 8, so each long route costs one additional empty tile. Every request
// has a collision-free path requiring at most two simultaneous service moves.
func hotelRoutes(rng *rand.Rand, count, long int) ([][]int, bool) {
	if long > 8-count {
		long = 8 - count
	}
	if long < 0 {
		long = 0
	}
	candidates := map[int][][]int{2: {}, 3: {}}
	for a := 0; a < 16; a++ {
		for b := 0; b < 16; b++ {
			if !HotelAdjacent(a, b) {
				continue
			}
			candidates[2] = append(candidates[2], []int{a, b})
			for c := 0; c < 16; c++ {
				if c != a && HotelAdjacent(b, c) {
					candidates[3] = append(candidates[3], []int{a, b, c})
				}
			}
		}
	}
	for _, k := range []int{2, 3} {
		r := candidates[k]
		rng.Shuffle(len(r), func(i, j int) { r[i], r[j] = r[j], r[i] })
	}
	chosen := [][]int{}
	steps := 0
	var visit func(int, uint16) bool
	visit = func(i int, used uint16) bool {
		if i == count {
			return true
		}
		length := 2
		if i < long {
			length = 3
		}
		for _, p := range candidates[length] {
			steps++
			if steps > 20000 {
				return false
			}
			var mask uint16
			for _, cell := range p {
				mask |= 1 << cell
			}
			if used&mask != 0 {
				continue
			}
			chosen = append(chosen, p)
			if visit(i+1, used|mask) {
				return true
			}
			chosen = chosen[:len(chosen)-1]
		}
		return false
	}
	ok := visit(0, 0)
	return chosen, ok
}
