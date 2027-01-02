package party

import (
	"reflect"
	"strings"
	"testing"
	"time"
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

func TestSketchCompositionalPromptPool(t *testing.T) {
	all := map[string]sketchPromptCard{}
	for family, cards := range sketchPromptPool {
		if len(cards) < 75 {
			t.Fatalf("family %d is too small: %d", family, len(cards))
		}
		for _, card := range cards {
			if card.family != family {
				t.Fatal("incorrect prompt family")
			}
			if _, duplicate := all[card.text]; duplicate {
				t.Fatalf("duplicate prompt %q", card.text)
			}
			if len(card.text) > 100 || len(strings.Fields(card.text)) < 4 {
				t.Fatalf("unusable drawing instruction %q", card.text)
			}
			all[card.text] = card
		}
	}
	if len(all) < 3500 {
		t.Fatalf("only %d unique prompts", len(all))
	}
	// Every max-size match uses all five prompt families, unique subjects,
	// unique motifs, and exact unique prompts. Hundreds of independent seeds
	// cover a broad fraction of the real corpus rather than testing only counts.
	sampled := map[string]bool{}
	seenMatches := map[string]bool{}
	players := []string{"a", "b", "c", "d", "e", "f", "g", "h"}
	for seed := int64(0); seed < 400; seed++ {
		engine, err := NewSketchRelay(players, seed)
		if err != nil {
			t.Fatal(err)
		}
		s := engine.(*sketchRelay)
		if len(s.prompts) != sketchRounds*len(players) {
			t.Fatal("incomplete match prompt set")
		}
		families, subjects, motifs, prompts := map[int]int{}, map[string]bool{}, map[string]bool{}, map[string]bool{}
		for _, text := range s.prompts {
			card, ok := all[text]
			if !ok {
				t.Fatalf("unknown prompt %q", text)
			}
			if subjects[card.subject] || motifs[card.motif] || prompts[text] {
				t.Fatalf("repeated subject/action in seed %d: %q", seed, text)
			}
			subjects[card.subject], motifs[card.motif], prompts[text], sampled[text] = true, true, true, true
			families[card.family]++
		}
		if len(families) != 5 {
			t.Fatalf("seed %d omitted a family", seed)
		}
		for _, n := range families {
			if n < 3 || n > 4 {
				t.Fatal("unbalanced prompt family")
			}
		}
		signature := strings.Join(s.prompts, "|")
		if seenMatches[signature] {
			t.Fatal("repeated entire match corpus")
		}
		seenMatches[signature] = true
		again, err := NewSketchRelay(players, seed)
		if err != nil || !reflect.DeepEqual(again.(*sketchRelay).prompts, s.prompts) {
			t.Fatal("same seed produced different prompts")
		}
		// Spectator and other player cannot inspect future assigned prompts.
		if _, leaked := s.Snapshot("").Data["prompt"]; leaked {
			t.Fatal("spectator prompt leak")
		}
		for _, player := range players {
			view := s.Snapshot(player)
			if _, leaked := view.Data["gallery"]; leaked {
				t.Fatal("future gallery leak")
			}
			if _, leaked := view.Data["prompts"]; leaked {
				t.Fatal("prompt pool leak")
			}
		}
	}
	if len(sampled) < 1900 {
		t.Fatalf("only %d prompts sampled across 400 matches", len(sampled))
	}
	t.Logf("%d unique prompts in 5 balanced families; %d distinct sampled over 400 seeded 8-player matches", len(all), len(sampled))
}

// Ten complete matches with different party sizes, doodles, imperfect
// interpretations, favourite votes, and occasional missing contributions.
func TestSketchRelaySimulatedParties(t *testing.T) {
	names := []string{"Ada", "Bex", "Cai", "Dio", "Eve", "Fox", "Gia", "Hal"}
	seen, passed, matched, surprises, voted := map[string]bool{}, 0, 0, 0, 0
	for match := 0; match < 10; match++ {
		players := names[:2+match%7]
		engine, err := NewSketchRelay(players, int64(901+match))
		if err != nil {
			t.Fatal(err)
		}
		s := engine.(*sketchRelay)
		sig := strings.Join(s.prompts, "|")
		if seen[sig] {
			t.Fatal("repeat match")
		}
		seen[sig] = true
		for round := 0; round < sketchRounds; round++ {
			for step := 0; step < s.stages; step++ {
				for i, p := range players {
					if (match+round+step+i)%13 == 0 {
						continue
					}
					a := sketchTestDraw()
					if step%2 == 0 {
						// Each simulated illustrator has a distinct palette and sparse
						// ink arrangement, rather than sending the same uniform canvas.
						parts := make([]string, 6)
						for j := range parts {
							parts[j] = strings.Repeat("A", 16+(i+j)%12) + strings.Repeat(string(sketchAlphabet[9+(match+i+step+j)%54]), 96) + strings.Repeat("A", 16-(i+j)%12)
						}
						a.Choices = parts
					} else {
						chain := s.assignedChain(i)
						original := chain.Prompt
						if step >= 3 && !chain.Entries[step-2].Passed {
							original = chain.Entries[step-2].Text
						}
						caption := []string{"A suspicious parcel arriving at midnight", "A pancake with enormous ears", "A delighted creature holding something"}[(match+step+i)%3]
						if (i+match+round)%3 == 0 {
							caption = original
						}
						a = Action{Kind: "caption", Text: caption}
					}
					if err := s.Act(p, a); err != nil {
						t.Fatal(err)
					}
				}
				s.Advance()
			}
			if len(players) >= 3 {
				for i, p := range players {
					view := s.Snapshot(p)
					own := view.Data["own_chain"].(string)
					best := ""
					rank := 0
					for _, c := range view.Data["gallery"].([]sketchChain) {
						if c.ID == own {
							continue
						}
						score := 0
						for _, e := range c.Entries {
							if e.By != "" {
								t.Fatal("identity leaking before vote")
							}
							if !e.Passed {
								score += 3
							}
							if e.Kind == "caption" && !sketchCaptionMatch(c.Prompt, e.Text) {
								score += (i + match) % 3
							}
						}
						if best == "" || score > rank {
							best, rank = c.ID, score
						}
					}
					if (match+i+round)%7 == 0 {
						continue
					}
					if err := s.Act(p, Action{Kind: "vote", Choice: best}); err != nil {
						t.Fatal(err)
					}
					voted++
				}
				s.Advance()
			}
			view := s.Snapshot("")
			if view.Phase != "reveal" {
				t.Fatal("reveal missing")
			}
			gain := map[string]int{}
			for _, c := range view.Data["gallery"].([]sketchChain) {
				if len(c.Entries) != s.stages {
					t.Fatal("chain has missing films")
				}
				for j, e := range c.Entries {
					if e.By == "" {
						t.Fatal("missing author after reveal")
					}
					if e.Passed {
						passed++
						continue
					}
					gain[e.By] += 20 + 10*c.Votes
					if e.Kind == "caption" {
						if e.Fidelity != captionFidelity(c, j) {
							t.Fatal("incorrect reveal badge")
						}
						if e.Fidelity == "match" {
							matched++
							gain[e.By] += 40
							if j > 0 && !c.Entries[j-1].Passed {
								gain[c.Entries[j-1].By] += 15
							}
						} else {
							surprises++
						}
					}
				}
			}
			actual := view.Data["round_points"].(map[string]int)
			for _, p := range players {
				if actual[p] != gain[p] {
					t.Fatalf("wrong gain: %s actual %d expected %d", p, actual[p], gain[p])
				}
			}
			s.Advance()
		}
		if s.Snapshot("").Phase != "done" {
			t.Fatal("did not finish")
		}
	}
	if len(seen) != 10 || passed == 0 || matched == 0 || surprises == 0 || voted == 0 {
		t.Fatal("simulation lacked variety")
	}
	t.Logf("10 complete matches; %d timed-out cards, %d matching captions, %d surprising captions, %d favourite votes", passed, matched, surprises, voted)
}

func TestSketchRelayFidelityFollowsActualInstruction(t *testing.T) {
	e, err := NewSketchRelay([]string{"a", "b", "c", "d"}, 85)
	if err != nil {
		t.Fatal(err)
	}
	s := e.(*sketchRelay)
	s.chains = []sketchChain{{
		ID: "film", Prompt: "A dragon playing chess",
		Entries: []sketchEntry{
			{Kind: "drawing", By: "a"}, {Kind: "caption", By: "b", Text: "A smiling fox in a hat"},
			{Kind: "drawing", By: "c"}, {Kind: "caption", By: "d", Text: "A smiling fox with a hat"},
		},
	}}
	s.revealRound()
	got := s.Snapshot("").Data["gallery"].([]sketchChain)[0]
	if got.Entries[1].Fidelity != "twist" || got.Entries[3].Fidelity != "match" {
		t.Fatalf("wrong verdict %v", got.Entries)
	}
	want := map[string]int{"a": 20, "b": 20, "c": 35, "d": 60}
	if !reflect.DeepEqual(s.scores, want) {
		t.Fatalf("scores got %v want %v", s.scores, want)
	}
	for _, index := range []int{1, 2} {
		missing := got
		missing.Entries = append([]sketchEntry(nil), got.Entries...)
		missing.Entries[index].Passed = true
		if verdict := captionFidelity(missing, 3); verdict != "restart" {
			t.Fatalf("missing earlier leg fabricated accuracy: %s", verdict)
		}
	}
	if !sketchCaptionMatch("Fox", "Fox") || !sketchCaptionMatch("foxes with hats", "foxes wearing hats") || sketchCaptionMatch("fox", "fox pretending to draw a rabbit turtle dinosaur airplane") {
		t.Fatal("short clue or word-stuffing regression")
	}
}

// Verify rejected inputs cannot mutate the game or expose another player's
// in-flight submission, including malformed alphabet/chunks and invalid UTF-8.
func TestSketchRelayRejectsCorruptActionsAtomically(t *testing.T) {
	players := []string{"Ada", "Bex", "Cai", "Dio", "Eve", "Fox", "Gia", "Hal"}
	for seed := int64(0); seed < 24; seed++ {
		e, err := NewSketchRelay(players, 4000+seed)
		if err != nil {
			t.Fatal(err)
		}
		s := e.(*sketchRelay)
		reject := func(actor string, a Action) {
			prior := []Snapshot{}
			for _, v := range append(append([]string{}, players...), "") {
				prior = append(prior, s.Snapshot(v))
			}
			if e.Act(actor, a) == nil {
				t.Fatalf("accepted invalid action %v in %s", a.Kind, s.stage)
			}
			for i, v := range append(append([]string{}, players...), "") {
				if !reflect.DeepEqual(prior[i], s.Snapshot(v)) {
					t.Fatalf("invalid action mutated %s snapshot", v)
				}
			}
		}
		for s.phase != "done" {
			switch s.stage {
			case "draw":
				corrupted := sketchTestDraw()
				corrupted.Choices[2] = strings.Repeat("!", 128)
				allblank := sketchTestDraw()
				for i := range allblank.Choices {
					allblank.Choices[i] = strings.Repeat("A", 128)
				}
				reject("Ada", corrupted)
				reject("Ada", allblank)
				reject("Ada", Action{Kind: "draw", Choices: []string{"J"}})
				reject("Ada", Action{Kind: "caption", Text: "stale"})
				reject("spectator", sketchTestDraw())
				valid := sketchTestDraw()
				if err := s.Act("Ada", valid); err != nil {
					t.Fatal(err)
				}
				valid.Choices[0] = "tampered"
				if own := s.Snapshot("Ada").Data["own"].(sketchEntry); len(own.Drawing) != sketchEncodedSize || strings.Contains(own.Drawing, "tampered") {
					t.Fatal("action slice alias")
				}
				reject("Ada", sketchTestDraw())
				if _, ok := s.Snapshot("Bex").Data["own"]; ok {
					t.Fatal("leaked other player's draft")
				}
			case "guess":
				for _, text := range []string{"!", "🐱🐱", "one\ntwo", "one\u200btwo", strings.Repeat("猫", 86), string([]byte{255, 255})} {
					reject("Ada", Action{Kind: "caption", Text: text})
				}
				reject("Ada", sketchTestDraw())
				reject("spectator", Action{Kind: "caption", Text: "good caption"})
				if err := s.Act("Ada", Action{Kind: "caption", Text: "एक नन्हा भालू"}); err != nil {
					t.Fatal(err)
				}
				reject("Ada", Action{Kind: "caption", Text: "duplicate"})
			case "vote":
				own := s.Snapshot("Ada").Data["own_chain"].(string)
				reject("Ada", Action{Kind: "vote", Choice: own})
				reject("Ada", Action{Kind: "vote", Choice: "future"})
				reject("spectator", Action{Kind: "vote", Choice: own})
				for _, c := range s.Snapshot("Ada").Data["gallery"].([]sketchChain) {
					for _, entry := range c.Entries {
						if entry.By != "" || entry.Fidelity != "" {
							t.Fatal("vote leaked identity/fidelity")
						}
					}
				}
				for _, c := range s.Snapshot("Ada").Data["gallery"].([]sketchChain) {
					if c.ID != own {
						if err := s.Act("Ada", Action{Kind: "vote", Choice: c.ID}); err != nil {
							t.Fatal(err)
						}
						break
					}
				}
			case "reveal":
				reject("Ada", sketchTestDraw())
			}
			s.Advance()
		}
		if s.Snapshot("Ada").Scores["Ada"] <= 0 || s.Snapshot("Bex").Scores["Bex"] != 0 {
			t.Fatal("timeout participant received phantom points or valid contribution lost")
		}
	}
	t.Log("24 full eight-player adversarial matches completed; no rejected action mutated a viewer's state")
}

func TestSketchRelayRevealBudgetScalesWithPartySize(t *testing.T) {
	for _, n := range []int{2, 4, 8} {
		players := []string{"a", "b", "c", "d", "e", "f", "g", "h"}[:n]
		e, err := NewSketchRelay(players, 9)
		if err != nil {
			t.Fatal(err)
		}
		for e.Snapshot("").Phase == "playing" {
			e.Advance()
		}
		if e.Snapshot("").Phase != "reveal" || e.Duration() != time.Duration(14+2*(n-2))*time.Second {
			t.Fatal("wrong reading time for party")
		}
	}
}
