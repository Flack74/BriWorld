package party

import (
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
