package party

import (
	"fmt"
	"math/rand"
	"strconv"
	"strings"
	"testing"
)

// Ten different complete matches with imperfect cooperating chefs: some call
// late, some send wrong destinations, some omit a plate. No simulated browser
// or claim of human fun; verifies outcomes under realistic setbacks.
func TestRoomServiceTenImperfectPlaythroughs(t *testing.T) {
	outcomes := map[string]bool{}
	totalMistakes, totalWaste, totalCorrect, totalMissed := 0, 0, 0, 0
	for match := 0; match < 10; match++ {
		n := 2 + match%5
		names := make([]string, n)
		for i := range names {
			names[i] = fmt.Sprintf("chef%d", i)
		}
		e, err := NewRoomService(names, int64(1000+match))
		if err != nil {
			t.Fatal(err)
		}
		s := e.(*roomService)
		rng := rand.New(rand.NewSource(int64(7300 + match)))
		for w := 1; w <= 4; w++ {
			routes := solveServiceWave(s)
			if routes == nil {
				t.Fatal("unsolvable")
			}
			for i, p := range names {
				// A rushed station can forget a call; this does not corrupt the ticket.
				for _, ing := range s.tickets[i].Recipe {
					if rng.Intn(5) != 0 {
						if err := s.Act(p, Action{Kind: "call", Choice: ing}); err != nil {
							t.Fatal(err)
						}
					}
				}
				choices := append([]string(nil), routes[i]...)
				if rng.Intn(5) == 0 || (w == 1 && i == 0 && match%2 == 0) {
					last := len(choices) - 1
					pieces := strings.Split(choices[last], ":")
					target, _ := strconv.Atoi(pieces[1])
					choices[last] = pieces[0] + ":" + strconv.Itoa((target+1)%n)
					totalMistakes++
				}
				if rng.Intn(13) == 0 {
					totalMistakes++
					continue
				}
				if err := s.Act(p, Action{Kind: "dispatch", Choices: choices}); err != nil {
					t.Fatal(err)
				}
			}
			s.Advance()
			for i, p := range names {
				items := s.deliveriesFor(p)
				selected := []string{}
				used := map[string]bool{}
				for _, ingredient := range s.tickets[i].Recipe {
					for _, item := range items {
						if item.Ingredient == ingredient && !used[item.ID] {
							used[item.ID] = true
							selected = append(selected, item.ID)
							break
						}
					}
				}
				if rng.Intn(10) == 0 {
					totalMistakes++
					continue
				}
				if err := s.Act(p, Action{Kind: "plate", Choices: selected}); err != nil {
					t.Fatal(err)
				}
			}
			before := map[string]int{}
			for p, v := range s.scores {
				before[p] = v
			}
			s.Advance()
			for _, r := range s.results {
				if r.Waste < 0 || r.Waste > r.Delivered || r.Points < 0 || r.Points > 100 || s.scores[r.Player] != before[r.Player]+r.Points {
					t.Fatalf("invalid imperfect result %+v", r)
				}
				if r.Correct && len(r.Plate) != len(r.Ticket.Recipe) {
					t.Fatal("partial plate scored correct")
				}
			}
			s.Advance()
		}
		if s.phase != "done" {
			t.Fatal("match not done")
		}
		totalCorrect += s.totalCorrect
		totalMissed += n*4 - s.totalCorrect
		totalWaste += s.totalWaste
		signature := fmt.Sprintf("%d:%d/%d/%v", n, s.totalCorrect, s.totalWaste, s.scores)
		outcomes[signature] = true
		t.Logf("match %d: %d chefs, %d/%d served, waste %d, final %v", match+1, n, s.totalCorrect, n*4, s.totalWaste, s.scores)
	}
	if len(outcomes) < 8 || totalMistakes == 0 || totalMissed == 0 || totalWaste == 0 || totalCorrect == 0 {
		t.Fatal("insufficient outcome variety")
	}
	t.Logf("10 complete imperfect matches: %d mistakes, %d correct, %d missed, %d waste, %d distinct score outcomes", totalMistakes, totalCorrect, totalMissed, totalWaste, len(outcomes))
}
