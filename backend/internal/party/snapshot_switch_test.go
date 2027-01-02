package party

import (
	"fmt"
	"reflect"
	"testing"
)

func TestSnapshotSwitchFourRoundsAndPrivacy(t *testing.T) {
	e, err := NewSnapshotSwitch([]string{"Ada", "Bex"}, 27)
	if err != nil {
		t.Fatal(err)
	}
	s := e.(*snapshotSwitch)
	seen := map[string]bool{}
	for round := 1; round <= snapshotRounds; round++ {
		observe := e.Snapshot("Ada")
		if observe.Data["stage"] != "observe" || observe.Round != round {
			t.Fatal("incorrect observe stage")
		}
		scene := observe.Data["scene"].(string)
		if seen[scene] {
			t.Fatal("repeated scene")
		}
		seen[scene] = true
		before := observe.Data["objects"].([]snapshotProp)
		if len(before) != 8 {
			t.Fatal("eight objects required")
		}
		if _, leak := observe.Data["changed"]; leak {
			t.Fatal("answer leaked")
		}
		if err := e.Act("guest", Action{Kind: "ready"}); err == nil {
			t.Fatal("guest marked ready")
		}
		if err := e.Act("Ada", Action{Kind: "ready"}); err != nil {
			t.Fatal(err)
		}
		if err := e.Act("Ada", Action{Kind: "ready"}); err == nil {
			t.Fatal("duplicate accepted")
		}
		if e.Ready() {
			t.Fatal("all players not ready")
		}
		if err := e.Act("Bex", Action{Kind: "ready"}); err != nil {
			t.Fatal(err)
		}
		e.Advance()
		v := e.Snapshot("Ada")
		after := v.Data["objects"].([]snapshotProp)
		changed := []string{}
		unchanged := []string{}
		for i, prop := range before {
			if after[i].ID != prop.ID || after[i].Variant < 0 || after[i].Variant > 2 {
				t.Fatal("invalid variant")
			}
			if prop.Variant != after[i].Variant {
				changed = append(changed, prop.ID)
			} else {
				unchanged = append(unchanged, prop.ID)
			}
		}
		if len(changed) != 2 {
			t.Fatal("exactly two changes required")
		}
		for _, field := range []string{"before", "changed", "results"} {
			if _, leak := v.Data[field]; leak {
				t.Fatalf("leaked %s during find stage", field)
			}
		}
		if err := e.Act("Ada", Action{Kind: "pin", Choice: changed[0]}); err != nil {
			t.Fatal(err)
		}
		if err := e.Act("Ada", Action{Kind: "pin", Choice: changed[1]}); err == nil {
			t.Fatal("second pin accepted")
		}
		if err := e.Act("Ada", Action{Kind: "lock", Choices: []string{changed[0], changed[0]}}); err == nil {
			t.Fatal("duplicate selection accepted")
		}
		if err := e.Act("Ada", Action{Kind: "lock", Choices: changed}); err != nil {
			t.Fatal(err)
		}
		if own := e.Snapshot("Bex").Data["own_choices"]; len(own.([]string)) != 0 {
			t.Fatal("other player's choices leaked")
		}
		if err := e.Act("Ada", Action{Kind: "pin", Choice: unchanged[0]}); err == nil {
			t.Fatal("pin after locking")
		}
		if err := e.Act("Bex", Action{Kind: "lock", Choices: unchanged[:2]}); err != nil {
			t.Fatal(err)
		}
		e.Advance()
		v = e.Snapshot("")
		if v.Phase != "reveal" || v.Scores["Ada"] != 120*round || v.Scores["Bex"] != 0 {
			t.Fatal("invalid scoring", v)
		}
		if !reflect.DeepEqual(v.Data["changed"], changed) {
			t.Fatal("reveal differs from real changes")
		}
		// Ensure caller can never mutate authoritative state.
		v.Data["before"].([]snapshotProp)[0].Variant = -1
		if s.before[0].Variant < 0 {
			t.Fatal("snapshot exposes source slice")
		}
		e.Advance()
	}
	if e.Snapshot("Ada").Phase != "done" {
		t.Fatal("did not finish")
	}
}

func TestSnapshotSwitchTimeouts(t *testing.T) {
	e, err := NewSnapshotSwitch([]string{"a", "b", "c", "d", "e", "f", "g", "h"}, 5)
	if err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 16 && e.Snapshot("").Phase != "done"; i++ {
		e.Advance()
	}
	if e.Snapshot("").Phase != "done" {
		t.Fatal("timeouts didn't terminate")
	}
	for _, score := range e.Snapshot("").Scores {
		if score != 0 {
			t.Fatal("timed out player gained points")
		}
	}
}

func TestSnapshotProceduralReplayVariety(t *testing.T) {
	catalog := snapshotsScenes()
	if len(catalog) != 8 {
		t.Fatalf("expected eight distinct scenes, got %d", len(catalog))
	}
	sceneIDs, allProps := map[string]bool{}, map[string]bool{}
	for _, scene := range catalog {
		if sceneIDs[scene.ID] || scene.Name == "" {
			t.Fatal("duplicate or unnamed scene")
		}
		sceneIDs[scene.ID] = true
		if len(scene.Props) != 8 {
			t.Fatalf("scene %s must have eight props", scene.ID)
		}
		ids := map[string]bool{}
		for _, prop := range scene.Props {
			if prop.ID == "" || prop.Label == "" || ids[prop.ID] {
				t.Fatalf("ambiguous prop %q in %s", prop.ID, scene.ID)
			}
			ids[prop.ID], allProps[prop.ID] = true, true
		}
	}
	if len(allProps) != 56 {
		t.Fatalf("expected 56 unique props, got %d", len(allProps))
	}
	seenRound, seenMatch, seenScene, seenLayout := map[string]bool{}, map[string]bool{}, map[string]bool{}, map[string]bool{}
	players := []string{"Ada", "Bex", "Cai", "Dio", "Eve", "Fox", "Gia", "Hal"}
	for seed := int64(0); seed < 500; seed++ {
		engine, err := NewSnapshotSwitch(players, seed)
		if err != nil {
			t.Fatal(err)
		}
		s := engine.(*snapshotSwitch)
		matchScenes := map[string]bool{}
		matchSig := ""
		for round := 1; round <= snapshotRounds; round++ {
			observe := s.Snapshot("Ada")
			scene := observe.Data["scene"].(string)
			if matchScenes[scene] {
				t.Fatal("scene repeated within a match")
			}
			seenScene[scene], matchScenes[scene] = true, true
			before := observe.Data["objects"].([]snapshotProp)
			layout, signature := scene, scene
			for _, prop := range before {
				if prop.Variant < 0 || prop.Variant > 2 {
					t.Fatal("invalid observed prop variant")
				}
				layout += "|" + prop.ID
				signature += fmt.Sprintf("|%s:%d", prop.ID, prop.Variant)
			}
			seenLayout[layout] = true
			if _, leak := observe.Data["changed"]; leak {
				t.Fatal("observe leaked solution")
			}
			if _, leak := observe.Data["after"]; leak {
				t.Fatal("observe leaked future frame")
			}
			s.Advance()
			find := s.Snapshot("Bex")
			after := find.Data["objects"].([]snapshotProp)
			changed := []string{}
			for i, prop := range after {
				if prop.ID != before[i].ID || prop.Label != before[i].Label {
					t.Fatal("placement changed between photos")
				}
				if prop.Variant < 0 || prop.Variant > 2 {
					t.Fatal("invalid changed variant")
				}
				if prop.Variant != before[i].Variant {
					changed = append(changed, prop.ID)
				}
				signature += fmt.Sprintf(">%d", prop.Variant)
			}
			if len(changed) != snapshotChangeCount {
				t.Fatalf("expected exactly 2 genuine changed props, found %v", changed)
			}
			for _, viewer := range []string{"Ada", "Bex", ""} {
				view := s.Snapshot(viewer)
				for _, field := range []string{"before", "changed", "results", "after"} {
					if _, leak := view.Data[field]; leak {
						t.Fatalf("find leaked %s", field)
					}
				}
			}
			if seenRound[signature] {
				t.Fatal("duplicate complete round across 500 sampled seeded matches")
			}
			seenRound[signature] = true
			matchSig += signature + ";"
			for _, player := range players {
				if err := s.Act(player, Action{Kind: "lock", Choices: changed}); err != nil {
					t.Fatal(err)
				}
			}
			if !s.Ready() {
				t.Fatal("all eight players locked")
			}
			s.Advance()
			reveal := s.Snapshot("")
			if !reflect.DeepEqual(reveal.Data["changed"], changed) || reveal.Scores["Ada"] != round*120 {
				t.Fatal("wrong actual change/scoring")
			}
			s.Advance()
		}
		if seenMatch[matchSig] {
			t.Fatal("repeated whole match")
		}
		seenMatch[matchSig] = true
		if s.Snapshot("").Phase != "done" {
			t.Fatal("match never finished")
		}
	}
	if len(seenScene) != 8 || len(seenLayout) < 1950 || len(seenRound) != 2000 {
		t.Fatalf("insufficient replay variety: scenes=%d layouts=%d rounds=%d", len(seenScene), len(seenLayout), len(seenRound))
	}
	t.Logf("%d authored scenes, %d distinct SVG props; %d unique placement layouts and %d distinct complete puzzles over 500 8-player matches", len(seenScene), len(allProps), len(seenLayout), len(seenRound))
}

// Simulated players use visible memory rather than the hidden solution:
// perfect, one remembered object, two mistaken guesses or timeout, plus pins.
func TestSnapshotSwitchSimulatedParties(t *testing.T) {
	names := []string{"Ada", "Bex", "Cai", "Dio", "Eve", "Fox", "Gia", "Hal"}
	perfect, partial, wrong, timeout, pins := 0, 0, 0, 0, 0
	for match := 0; match < 10; match++ {
		players := names[:2+match%7]
		e, err := NewSnapshotSwitch(players, int64(901+match))
		if err != nil {
			t.Fatal(err)
		}
		expected := map[string]int{}
		for round := 0; round < snapshotRounds; round++ {
			before := e.Snapshot(players[0]).Data["objects"].([]snapshotProp)
			for i, p := range players {
				if (i+round)%4 != 0 {
					if err := e.Act(p, Action{Kind: "ready"}); err != nil {
						t.Fatal(err)
					}
				}
			}
			e.Advance()
			after := e.Snapshot(players[0]).Data["objects"].([]snapshotProp)
			var changed, unchanged []string
			for i, b := range before {
				if after[i].Variant != b.Variant {
					changed = append(changed, b.ID)
				} else {
					unchanged = append(unchanged, b.ID)
				}
			}
			if len(changed) != 2 {
				t.Fatal("observation mismatch")
			}
			for i, p := range players {
				var choice []string
				score := 0
				switch (match + round + i) % 4 {
				case 0:
					choice = changed
					score = 120
					perfect++
				case 1:
					choice = []string{changed[i%2], unchanged[(match+i)%len(unchanged)]}
					score = 50
					partial++
				case 2:
					choice = unchanged[:2]
					wrong++
				case 3:
					timeout++
					continue
				}
				if (match+round+i)%3 == 0 {
					if err := e.Act(p, Action{Kind: "pin", Choice: choice[0]}); err != nil {
						t.Fatal(err)
					}
					pins++
				}
				if err := e.Act(p, Action{Kind: "lock", Choices: choice}); err != nil {
					t.Fatal(err)
				}
				expected[p] += score
			}
			e.Advance()
			view := e.Snapshot("")
			if view.Phase != "reveal" || !reflect.DeepEqual(view.Data["changed"], changed) {
				t.Fatal("wrong true reveal")
			}
			for _, p := range players {
				if view.Scores[p] != expected[p] {
					t.Fatal("wrong cumulative score")
				}
			}
			e.Advance()
		}
		if e.Snapshot("").Phase != "done" {
			t.Fatal("didn't finish")
		}
	}
	if perfect == 0 || partial == 0 || wrong == 0 || timeout == 0 || pins == 0 {
		t.Fatal("simulation lacked outcome variety")
	}
	t.Logf("10 complete matches; perfect=%d partial=%d wrong=%d timeout=%d shared pins=%d", perfect, partial, wrong, timeout, pins)
}
