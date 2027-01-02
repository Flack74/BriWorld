package party

import (
	"reflect"
	"testing"
)

func TestTumblewoodSeedAndValidation(t *testing.T) {
	a, err := NewTumblewood([]string{"a", "b"}, 19)
	if err != nil {
		t.Fatal(err)
	}
	b, _ := NewTumblewood([]string{"a", "b"}, 19)
	if !reflect.DeepEqual(a.Snapshot("a"), b.Snapshot("a")) {
		t.Fatal("seed changed")
	}
	if _, err = NewTumblewood([]string{"x", "x"}, 0); err == nil {
		t.Fatal("accepted duplicate")
	}
	if _, err = NewTumblewood([]string{"1", "2", "3", "4", "5"}, 0); err == nil {
		t.Fatal("accepted fifth player")
	}
	if err = a.Act("spectator", Action{Kind: "place", Choice: "path", Number: 17}); err == nil {
		t.Fatal("accepted spectator")
	}
	if err = a.Act("a", Action{Kind: "place", Choice: "invalid", Number: 17}); err == nil {
		t.Fatal("invalid tile")
	}
	if err = a.Act("a", Action{Kind: "place", Choice: "path", Number: 22}); err == nil {
		t.Fatal("overwrote gate")
	}
	if err = a.Act("a", Action{Kind: "place", Choice: "path", Number: -1}); err == nil {
		t.Fatal("invalid coord")
	}
	cell := 0
	for i, tile := range a.(*tumblewood).board {
		if tile == "grass" {
			cell = i
			break
		}
	}
	if err = a.Act("a", Action{Kind: "place", Choice: "path", Number: cell}); err != nil {
		t.Fatal(err)
	}
	if err = a.Act("b", Action{Kind: "place", Choice: "tree", Number: cell}); err == nil {
		t.Fatal("occupied slot")
	}
	if err = a.Act("b", Action{Kind: "remove", Number: cell}); err == nil {
		t.Fatal("removed another player's prop")
	}
	if err = a.Act("a", Action{Kind: "remove", Number: cell}); err != nil {
		t.Fatal(err)
	}
	s := a.Snapshot("a")
	if s.Data["stock"].(map[string]int)["path"] != 8 {
		t.Fatal("undo didn't restore")
	}
	if err = a.Act("a", Action{Kind: "open"}); err != nil {
		t.Fatal(err)
	}
	if a.Ready() {
		t.Fatal("one of two players locked")
	}
	if err = a.Act("a", Action{Kind: "place", Choice: "path", Number: 17}); err == nil {
		t.Fatal("locked player built")
	}
	if err = a.Act("b", Action{Kind: "open"}); err != nil || !a.Ready() {
		t.Fatal("both locks didn't advance")
	}
	a.Advance()
	if a.Snapshot("a").Phase != "reveal" {
		t.Fatal("no reveal")
	}
	a.Advance()
	if a.Snapshot("a").Round != 2 || a.Snapshot("a").Phase != "playing" {
		t.Fatal("round didn't reset")
	}
}
func TestTumblewoodPathConnectivityAndWish(t *testing.T) {
	eng, _ := NewTumblewood([]string{"a"}, 91)
	e := eng.(*tumblewood)
	for i, tile := range e.board {
		if tile == "rock" {
			e.board[i] = "grass"
		}
	}
	e.contract = nil
	e.guests = []tumblewoodGuest{{ID: "fern", Name: "Fern", Features: [2]string{"tree", "bench"}}}
	for _, a := range []Action{{Kind: "place", Choice: "tree", Number: 11}, {Kind: "place", Choice: "bench", Number: 13}, {Kind: "place", Choice: "path", Number: 12}} {
		if err := e.Act("a", a); err != nil {
			t.Fatal(err)
		}
	}
	if got := e.evaluate().Earned; got != 0 {
		t.Fatalf("unconnected scored %d", got)
	}
	if err := e.Act("a", Action{Kind: "place", Choice: "path", Number: 17}); err != nil {
		t.Fatal(err)
	}
	if got := e.evaluate().Earned; got != 60 {
		t.Fatalf("connected earned %d", got)
	}
	e.Advance()
	s := e.Snapshot("a")
	if s.Scores["a"] != 60 {
		t.Fatal("wrong server score")
	}
	e.Advance()
	e.Advance()
	e.Advance()
	e.Advance()
	e.Advance()
	if e.Snapshot("a").Phase != "done" {
		t.Fatal("game never concluded")
	}
}
func TestTumblewoodBudgetsAndSnapshotCopies(t *testing.T) {
	eng, _ := NewTumblewood([]string{"a"}, 21)
	e := eng.(*tumblewood)
	for i := range e.board {
		if e.board[i] != "grass" {
			continue
		}
		if e.stock["path"] == 0 {
			break
		}
		if err := e.Act("a", Action{Kind: "place", Choice: "path", Number: i}); err != nil {
			t.Fatal(err)
		}
	}
	if e.stock["path"] != 0 {
		t.Fatal("not spent")
	}
	for i := range e.board {
		if e.board[i] == "grass" {
			if err := e.Act("a", Action{Kind: "place", Choice: "path", Number: i}); err == nil {
				t.Fatal("overstock")
			}
			break
		}
	}
	s := e.Snapshot("spectator")
	s.Data["board"].([]string)[22] = "tree"
	if e.board[22] != "gate" {
		t.Fatal("snapshot mutated engine")
	}
	for _, tile := range []string{"bench", "tree", "pond", "flowers", "kiosk"} {
		for i := range e.board {
			if e.board[i] != "grass" || e.stock[tile] == 0 || len(e.owners) >= tumblewoodBudget {
				continue
			}
			if err := e.Act("a", Action{Kind: "place", Choice: tile, Number: i}); err != nil {
				t.Fatal(err)
			}
		}
	}
	if len(e.owners) != tumblewoodBudget {
		t.Fatal("bad budget")
	}
	for i := range e.board {
		if e.board[i] == "grass" {
			if err := e.Act("a", Action{Kind: "place", Choice: "kiosk", Number: i}); err == nil {
				t.Fatal("over budget")
			}
			break
		}
	}
}

func TestTumblewoodZoneAndCompactBonus(t *testing.T) {
	eng, _ := NewTumblewood([]string{"a"}, 19)
	e := eng.(*tumblewood)
	for i, tile := range e.board {
		if tile == "rock" {
			e.board[i] = "grass"
		}
	}
	e.contract = nil
	e.guests = []tumblewoodGuest{{ID: "fern", Name: "Fern", Zone: "quiet", Features: [2]string{"tree", "bench"}}}
	for _, a := range []Action{{Kind: "place", Choice: "path", Number: 17}, {Kind: "place", Choice: "tree", Number: 16}, {Kind: "place", Choice: "bench", Number: 18}} {
		if err := e.Act("a", a); err != nil {
			t.Fatal(err)
		}
	}
	if got := e.evaluate(); got.Earned != 0 || got.GuestsHappy != 0 {
		t.Fatalf("quiet guest accepted too close to gate: %+v", got)
	}
	for _, a := range []Action{{Kind: "place", Choice: "path", Number: 12}, {Kind: "place", Choice: "path", Number: 7}, {Kind: "place", Choice: "tree", Number: 6}, {Kind: "place", Choice: "bench", Number: 8}} {
		if err := e.Act("a", a); err != nil {
			t.Fatal(err)
		}
	}
	if got := e.evaluate(); got.Earned != 60 || got.Bonus != 10 {
		t.Fatalf("correct quiet placement didn't earn 60: %+v", got)
	}
	for _, cell := range []int{0, 1, 2, 3} {
		if err := e.Act("a", Action{Kind: "place", Choice: "path", Number: cell}); err != nil {
			t.Fatal(err)
		}
	}
	if got := e.evaluate(); got.Earned != 50 || got.Bonus != 0 {
		t.Fatalf("wasted paths improperly earned compact bonus: %+v", got)
	}
}

func TestTumblewoodExpeditionVariety(t *testing.T) {
	engine, err := NewTumblewood([]string{"ranger"}, 1234)
	if err != nil {
		t.Fatal(err)
	}
	terrains := map[string]bool{}
	weather := map[string]bool{}
	guests := map[string]bool{}
	for round := 1; round <= tumblewoodRounds; round++ {
		snap := engine.Snapshot("ranger")
		terrain := snap.Data["layout"].(string)
		sky := snap.Data["weather"].(string)
		if terrains[terrain] || weather[sky] {
			t.Fatal("terrain or sky repeated during same expedition")
		}
		terrains[terrain] = true
		weather[sky] = true
		for _, guest := range snap.Data["guests"].([]tumblewoodGuest) {
			guests[guest.ID] = true
		}
		engine.Advance()
		engine.Advance()
	}
	if len(guests) != len(tumblewoodGuests) {
		t.Fatalf("only %d visitors seen", len(guests))
	}
}
