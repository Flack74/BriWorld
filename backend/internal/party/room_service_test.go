package party

import (
	"encoding/json"
	"fmt"
	"reflect"
	"strconv"
	"testing"
)

func TestRoomServicePerfectWavesAndPrivacy(t *testing.T) {
	for _, count := range []int{2, 3, 6, 8} {
		players := make([]string, count)
		for i := range players {
			players[i] = fmt.Sprintf("chef%d", i)
		}
		eng, err := NewRoomService(players, 42)
		if err != nil {
			t.Fatal(err)
		}
		s := eng.(*roomService)
		for round := 1; round <= s.total; round++ {
			if s.stage != "dispatch" || s.Snapshot("").Phase != "playing" || s.round != round {
				t.Fatalf("bad wave start: %+v", s)
			}
			public := s.Snapshot("")
			for _, field := range []string{"ticket", "supply", "deliveries", "sent", "my_plate"} {
				if _, ok := public.Data[field]; ok {
					t.Fatalf("spectator got %s", field)
				}
			}
			for i, p := range players {
				mine := s.Snapshot(p)
				if got := mine.Data["ticket"].(serviceTicket); !reflect.DeepEqual(got, s.tickets[i]) {
					t.Fatal("private ticket mismatch")
				}
				for _, ingredient := range s.tickets[i].Recipe {
					if err := s.Act(p, Action{Kind: "call", Choice: ingredient}); err != nil {
						t.Fatal(err)
					}
					if err := s.Act(p, Action{Kind: "call", Choice: ingredient}); err == nil {
						t.Fatal("repeat call accepted")
					}
				}
				targets := []int{i, (i + count - 1) % count}
				required := []string{s.tickets[i].Recipe[0], s.tickets[targets[1]].Recipe[1]}
				picks := []string{}
				used := map[string]bool{}
				for j, name := range required {
					for _, item := range s.supplies[i] {
						if item.Ingredient == name && !used[item.ID] {
							used[item.ID] = true
							picks = append(picks, item.ID+":"+strconv.Itoa(targets[j]))
							break
						}
					}
				}
				if len(picks) != 2 {
					t.Fatal("unsolvable wave")
				}
				if err := s.Act(p, Action{Kind: "dispatch", Choices: picks}); err != nil {
					t.Fatal(err)
				}
				if err := s.Act(p, Action{Kind: "dispatch", Choices: picks}); err == nil {
					t.Fatal("duplicate dispatch accepted")
				}
			}
			if !s.Ready() {
				t.Fatal("all dispatched but not ready")
			}
			s.Advance()
			if s.stage != "plate" || s.Ready() {
				t.Fatal("plate stage did not wait")
			}
			for _, p := range players {
				items := s.deliveriesFor(p)
				if len(items) != 2 {
					t.Fatalf("want 2 deliveries, got %d", len(items))
				}
				if err := s.Act(p, Action{Kind: "plate", Choices: []string{items[0].ID, items[1].ID}}); err != nil {
					t.Fatal(err)
				}
			}
			if _, ok := s.Snapshot("").Data["my_plate"]; ok {
				t.Fatal("spectator sees plate before reveal")
			}
			if !s.Ready() {
				t.Fatal("plates should be ready")
			}
			s.Advance()
			if got := s.Snapshot("").Phase; got != "reveal" {
				t.Fatalf("not reveal: %s", got)
			}
			for _, p := range players {
				if s.scores[p] != 100*round {
					t.Fatalf("unexpected score: %v", s.scores)
				}
			}
			if s.totalCorrect != round*count || s.totalWaste != 0 {
				t.Fatalf("bad aggregate stats: %d / %d", s.totalCorrect, s.totalWaste)
			}
			s.Advance()
		}
		if s.phase != "done" {
			t.Fatal("game should finish")
		}
		s.Advance()
		if s.scores[players[0]] != 100*s.total {
			t.Fatal("score changed after done")
		}
	}
}

func TestRoomServiceTimeoutAndValidation(t *testing.T) {
	if _, err := NewRoomService([]string{"x"}, 3); err == nil {
		t.Fatal("solo accepted")
	}
	if _, err := NewRoomService([]string{"x", "x"}, 3); err == nil {
		t.Fatal("duplicate accepted")
	}
	e, _ := NewRoomService([]string{"a", "b"}, 3)
	s := e.(*roomService)
	supply := s.supplies[0][0].ID
	for _, a := range []Action{
		{Kind: "dispatch", Choices: []string{supply + ":8"}},
		{Kind: "dispatch", Choices: []string{supply + ":0", supply + ":1"}},
		{Kind: "dispatch", Choices: []string{s.supplies[1][0].ID + ":0"}},
		{Kind: "dispatch", Choices: []string{supply + ":00"}},
		{Kind: "dispatch", Choices: []string{supply + ":0", s.supplies[0][1].ID + ":0", s.supplies[0][2].ID + ":0"}},
		{Kind: "call", Choice: "made up"},
		{Kind: "plate", Choices: []string{supply}},
	} {
		if err := s.Act("a", a); err == nil {
			t.Fatalf("accepted invalid action: %#v", a)
		}
	}
	if err := s.Act("spectator", Action{Kind: "dispatch"}); err == nil {
		t.Fatal("spectator act accepted")
	}
	s.Advance()
	if len(s.deliveriesFor("a")) != 0 {
		t.Fatal("timeout created phantom item")
	}
	if err := s.Act("a", Action{Kind: "plate", Choices: []string{supply}}); err == nil {
		t.Fatal("phantom portion allowed")
	}
	s.Advance()
	for _, p := range s.players {
		if s.scores[p] != 0 {
			t.Fatal("missing plate earned points")
		}
	}
	s.Advance()
	if s.round != 2 || s.stage != "dispatch" {
		t.Fatal("timeout did not advance")
	}
	// Verify deterministic shuffle for the same seed and no private data
	// in empty/unknown viewer snapshots.
	q, _ := NewRoomService([]string{"a", "b"}, 3)
	r, _ := NewRoomService([]string{"a", "b"}, 3)
	j1, _ := json.Marshal(q.Snapshot("a"))
	j2, _ := json.Marshal(r.Snapshot("a"))
	if string(j1) != string(j2) {
		t.Fatal("non-deterministic seed")
	}
	if _, ok := q.Snapshot("unknown").Data["supply"]; ok {
		t.Fatal("unknown got pantry")
	}
}
