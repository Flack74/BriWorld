package party

import (
	"reflect"
	"strings"
	"testing"
)

func sketchTestDraw() Action {
	drawing := strings.Repeat("J", sketchEncodedSize) // each pixel = 1
	parts := []string{}
	for i := 0; i < len(drawing); i += 128 {
		parts = append(parts, drawing[i:i+128])
	}
	return Action{Kind: "draw", Choices: parts}
}

func TestSketchRelayPrivateStages(t *testing.T) {
	players := []string{"Ada", "Bex", "Cai", "Dio"}
	e, err := NewSketchRelay(players, 8)
	if err != nil {
		t.Fatal(err)
	}
	v := e.Snapshot("Ada")
	prompt, ok := v.Data["prompt"].(string)
	if !ok || prompt == "" {
		t.Fatal("private prompt absent")
	}
	if other := e.Snapshot("Bex").Data["prompt"]; other == prompt {
		t.Fatal("participants received identical prompts")
	}
	if _, leaked := e.Snapshot("").Data["prompt"]; leaked {
		t.Fatal("spectator received prompt")
	}
	if e.Ready() {
		t.Fatal("ready at start")
	}
	for _, p := range players {
		if err := e.Act(p, sketchTestDraw()); err != nil {
			t.Fatal(err)
		}
	}
	if err := e.Act("Ada", sketchTestDraw()); err == nil {
		t.Fatal("duplicate accepted")
	}
	if !e.Ready() {
		t.Fatal("draw stage must be ready")
	}
	e.Advance()
	v = e.Snapshot("Ada")
	input, ok := v.Data["input"].(sketchEntry)
	if !ok || input.Kind != "drawing" || len(input.Drawing) != sketchEncodedSize || input.By != "" {
		t.Fatalf("invalid or identifying private previous card: %#v", input)
	}
	if _, leak := v.Data["prompt"]; leak {
		t.Fatal("guess stage received original prompt")
	}
	if _, leak := e.Snapshot("").Data["input"]; leak {
		t.Fatal("spectator received drawing")
	}
	for _, p := range players {
		if err := e.Act(p, Action{Kind: "caption", Text: "A mysterious animal"}); err != nil {
			t.Fatal(err)
		}
	}
	e.Advance()
	for _, p := range players {
		if err := e.Act(p, sketchTestDraw()); err != nil {
			t.Fatal(err)
		}
	}
	e.Advance()
	for _, p := range players {
		if err := e.Act(p, Action{Kind: "caption", Text: "A mysterious animal"}); err != nil {
			t.Fatal(err)
		}
	}
	e.Advance()
	v = e.Snapshot("Ada")
	if v.Phase != "playing" || v.Data["stage"] != "vote" {
		t.Fatal("missing vote stage")
	}
	for _, c := range v.Data["gallery"].([]sketchChain) {
		for _, entry := range c.Entries {
			if entry.By != "" {
				t.Fatal("anonymous gallery revealed author identity")
			}
		}
	}
	own := v.Data["own_chain"].(string)
	if err := e.Act("Ada", Action{Kind: "vote", Choice: own}); err == nil {
		t.Fatal("self-vote accepted")
	}
	for _, p := range players {
		v := e.Snapshot(p)
		own := v.Data["own_chain"].(string)
		for _, c := range v.Data["gallery"].([]sketchChain) {
			if c.ID != own {
				if err := e.Act(p, Action{Kind: "vote", Choice: c.ID}); err != nil {
					t.Fatal(err)
				}
				break
			}
		}
	}
	e.Advance()
	v = e.Snapshot("Ada")
	if v.Phase != "reveal" || v.Scores["Ada"] < 80 {
		t.Fatal("score/reveal missing")
	}
	foundAuthor := false
	for _, c := range v.Data["gallery"].([]sketchChain) {
		for _, entry := range c.Entries {
			foundAuthor = foundAuthor || entry.By == "Ada"
		}
	}
	if !foundAuthor {
		t.Fatal("reveal omitted author")
	}
	// Derived snapshots must not mutate shared entries.
	v.Data["gallery"].([]sketchChain)[0].Entries[0].By = "malicious"
	if reflect.DeepEqual(v.Data["gallery"], e.Snapshot("Ada").Data["gallery"]) {
		t.Fatal("gallery references authoritative state")
	}
}

func TestSketchRelayTimeoutAndInputBounds(t *testing.T) {
	e, err := NewSketchRelay([]string{"Ada", "Bex"}, 5)
	if err != nil {
		t.Fatal(err)
	}
	invalid := []Action{
		{Kind: "draw", Choices: []string{"bad"}}, {Kind: "draw", Text: "abc"},
		{Kind: "draw", Choices: []string{strings.Repeat("A", 128), strings.Repeat("A", 128), strings.Repeat("A", 128), strings.Repeat("A", 128), strings.Repeat("A", 128), strings.Repeat("A", 128)}},
	}
	for _, a := range invalid {
		if e.Act("Ada", a) == nil {
			t.Fatal("invalid draw accepted")
		}
	}
	if e.Act("guest", sketchTestDraw()) == nil {
		t.Fatal("spectator action accepted")
	}
	for round := 1; round <= sketchRounds; round++ {
		e.Advance()
		v := e.Snapshot("Ada")
		if in := v.Data["input"].(sketchEntry); !in.Passed || in.Drawing != "" || in.By != "" {
			t.Fatalf("timeout created fake content %#v", in)
		}
		if e.Act("Ada", Action{Kind: "caption", Text: strings.Repeat("x", 101)}) == nil {
			t.Fatal("oversize caption accepted")
		}
		e.Advance()
		if e.Snapshot("").Phase != "reveal" {
			t.Fatal("two-person skipped straight past reveal")
		}
		e.Advance()
	}
	if e.Snapshot("").Phase != "done" || e.Snapshot("").Scores["Ada"] != 0 {
		t.Fatal("timeouts must finish without awarding fake points")
	}
}

func TestSketchRelayEightPlayerLifecycle(t *testing.T) {
	e, err := NewSketchRelay([]string{"a", "b", "c", "d", "e", "f", "g", "h"}, 9)
	if err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 30 && e.Snapshot("").Phase != "done"; i++ {
		e.Advance()
	}
	if e.Snapshot("").Phase != "done" {
		t.Fatal("did not reach done")
	}
}
