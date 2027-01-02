package party

import (
	"encoding/json"
	"fmt"
	"math/rand"
	"reflect"
	"strings"
	"testing"
)

func museumPlayers(n int) []string {
	p := []string{"Mira", "Niko", "Tess", "Kai", "Rin", "Sol", "Ash", "Pip"}
	return p[:n]
}
func TestMidnightMuseumPrivacyAndLivePhases(t *testing.T) {
	for _, n := range []int{4, 8} {
		e0, err := NewMidnightMuseum(museumPlayers(n), int64(n))
		if err != nil {
			t.Fatal(err)
		}
		e := e0.(*midnightMuseum)
		witness := ""
		for _, p := range e.players {
			if p != e.thief {
				witness = p
				break
			}
		}
		thiefView := e.Snapshot(e.thief)
		if thiefView.Data["role"] != "thief" || thiefView.Data["secret_object"] != e.target.Name {
			t.Fatal("thief missing brief")
		}
		view := e.Snapshot(witness)
		if view.Data["role"] != "witness" || view.Data["secret_object"] != nil || view.Data["thief"] != nil {
			t.Fatal("witness leaked solution")
		}
		for _, viewer := range []string{"", "not a member"} {
			v := e.Snapshot(viewer)
			for _, key := range []string{"role", "clue", "secret_object", "thief", "target", "own_ballot", "inspect_result"} {
				if _, ok := v.Data[key]; ok {
					t.Fatalf("spectator leak: %s", key)
				}
			}
		}
		// Invalid and duplicate inputs leave state unchanged.
		before := e.Snapshot(witness)
		if e.Act("outsider", Action{Kind: "ready"}) == nil || e.Act(witness, Action{Kind: "vote", Choices: []string{e.thief, e.target.ID}}) == nil || e.Act(witness, Action{Kind: "inspect", Choice: "bad station"}) == nil {
			t.Fatal("bad action accepted")
		}
		if !reflect.DeepEqual(before, e.Snapshot(witness)) {
			t.Fatal("invalid action mutated snapshot")
		}
		// A short Hindi/English statement can legitimately use >160 UTF-8 bytes.
		if err = e.Act(witness, Action{Kind: "statement", Text: strings.Repeat("न", 60)}); err != nil {
			t.Fatal("valid localized statement rejected", err)
		}
		if e.Act(witness, Action{Kind: "statement", Text: "duplicate"}) == nil {
			t.Fatal("duplicate testimony accepted")
		}
		if err = e.Act(witness, Action{Kind: "inspect", Choice: "camera"}); err != nil {
			t.Fatal(err)
		}
		if e.Act(witness, Action{Kind: "inspect", Choice: "ledger"}) == nil {
			t.Fatal("duplicate inspection")
		}
		if err = e.Act(witness, Action{Kind: "share_inspection"}); err != nil {
			t.Fatal(err)
		}
		if e.Act(witness, Action{Kind: "share_inspection"}) == nil {
			t.Fatal("duplicate share")
		}
		for _, p := range e.players {
			if err = e.Act(p, Action{Kind: "pin"}); err != nil {
				t.Fatal(err)
			}
			if e.Act(p, Action{Kind: "pin"}) == nil {
				t.Fatal("duplicate pin")
			}
			if err = e.Act(p, Action{Kind: "ready"}); err != nil {
				t.Fatal(err)
			}
			if e.Act(p, Action{Kind: "statement", Text: "late"}) == nil {
				t.Fatal("locked witness acted")
			}
		}
		if !e.Ready() {
			t.Fatal("investigation not ready")
		}
		e.Advance()
		if e.Snapshot("").Data["stage"] != "vote" {
			t.Fatal("wrong phase")
		}
		for _, p := range e.players {
			choice := []string{e.thief, e.target.ID}
			if err = e.Act(p, Action{Kind: "vote", Choices: choice}); err != nil {
				t.Fatal(err)
			}
			if e.Act(p, Action{Kind: "vote", Choices: choice}) == nil {
				t.Fatal("double vote")
			}
			if _, ok := e.Snapshot("").Data["own_ballot"]; ok {
				t.Fatal("spectator ballot leak")
			}
		}
		if !e.Ready() {
			t.Fatal("ballot not ready")
		}
		e.Advance()
		reveal := e.Snapshot("")
		if reveal.Phase != "reveal" || reveal.Data["caught"] != true || reveal.Data["target"] != e.target.Name || reveal.Scores[witness] != 150 || reveal.Scores[e.thief] != 0 {
			t.Fatalf("unexpected score %+v", reveal)
		}
	}
}

func TestMidnightMuseumTimeoutRotateAndUniqueClues(t *testing.T) {
	e0, err := NewMidnightMuseum(museumPlayers(4), 49)
	if err != nil {
		t.Fatal(err)
	}
	e := e0.(*midnightMuseum)
	used := map[string]bool{}
	for i := 0; i < museumRounds; i++ {
		if used[e.thief] {
			t.Fatal("thief did not rotate")
		}
		used[e.thief] = true
		if (e.evidence[e.thief].Alibi == e.thief) != e.forged || e.evidence[e.thief].Excluded != e.target.ID {
			t.Fatal("fake report format or exclusion invalid")
		}
		honestPlayers := map[string]bool{}
		honestObjects := map[string]bool{}
		for p, ev := range e.evidence {
			if p == e.thief {
				continue
			}
			honestPlayers[ev.Alibi] = true
			honestObjects[ev.Excluded] = true
		}
		for _, p := range e.players {
			if p != e.thief && !honestPlayers[p] {
				t.Fatal("missing alibi", p)
			}
		}
		for _, x := range e.exhibits {
			if x.ID != e.target.ID && !honestObjects[x.ID] {
				t.Fatal("missing object", x.ID)
			}
		}
		// Timeout on both phases awards nothing; round progresses.
		e.Advance()
		e.Advance()
		if !reflect.DeepEqual(e.Snapshot("").Scores, map[string]int{"Mira": 0, "Niko": 0, "Tess": 0, "Kai": 0}) {
			t.Fatal("timeout points")
		}
		e.Advance()
	}
	if e.Snapshot("").Phase != "done" {
		t.Fatal("game not done")
	}
	b, _ := json.Marshal(e.Snapshot(""))
	if !json.Valid(b) {
		t.Fatal("invalid snapshot")
	}
}

// Opening case is solvable by pins. Forged-register cases deliberately yield
// two hypotheses until a verified station is used. Every sentence is checked.
func TestMidnightMuseumCorpusProperties(t *testing.T) {
	signatures := map[string]bool{}
	objects := map[string]bool{}
	cases := map[string]bool{}
	for n := 4; n <= 8; n++ {
		for seed := int64(0); seed < 120; seed++ {
			a, _ := NewMidnightMuseum(museumPlayers(n), seed)
			b, _ := NewMidnightMuseum(museumPlayers(n), seed)
			e := a.(*midnightMuseum)
			seenObjects := map[string]bool{}
			seenCases := map[string]bool{}
			for i := 0; i < museumRounds; i++ {
				if !reflect.DeepEqual(a.Snapshot(""), b.Snapshot("")) {
					t.Fatal("nondeterministic public case", seed)
				}
				if seenCases[e.scenario.Title] {
					t.Fatal("scenario repeated")
				}
				seenCases[e.scenario.Title] = true
				cases[e.scenario.Title] = true
				ids := ""
				for _, x := range e.exhibits {
					if seenObjects[x.ID] {
						t.Fatal("exhibit repeated", x.ID)
					}
					seenObjects[x.ID] = true
					objects[x.ID] = true
					ids += x.ID + ","
				}
				signatures[e.scenario.Title+ids] = true
				for p, ev := range e.evidence {
					var name string
					for _, x := range e.exhibits {
						if x.ID == ev.Excluded {
							name = x.Name
						}
					}
					if name == "" || e.clues[p] != fmt.Sprintf(e.scenario.Alibi, ev.Alibi)+" "+fmt.Sprintf(e.scenario.Exclusion, name) {
						t.Fatal("evidence text disagreement")
					}
				}
				hypotheses := museumHypotheses(e)
				if e.forged && len(hypotheses) != 2 || !e.forged && len(hypotheses) != 1 {
					t.Fatalf("unexpected ambiguity forged=%v hypotheses=%v", e.forged, hypotheses)
				}
				camera := []museumBallot{}
				cabinet := []museumBallot{}
				for _, h := range hypotheses {
					if h.Suspect != e.verifiedAlibi {
						camera = append(camera, h)
					}
					if h.Object != e.verifiedExhibit {
						cabinet = append(cabinet, h)
					}
				}
				want := museumBallot{e.thief, e.target.ID}
				if len(camera) != 1 || camera[0] != want || len(cabinet) != 1 || cabinet[0] != want {
					t.Fatal("verification did not uniquely solve case")
				}
				// Public case theme and exhibit lineup never include role/solution facts.
				for _, key := range []string{"role", "clue", "target", "thief", "secret_object"} {
					if _, ok := a.Snapshot("").Data[key]; ok {
						t.Fatal("public private field", key)
					}
				}
				for j := 0; j < 3; j++ {
					a.Advance()
					b.Advance()
				}
			}
		}
	}
	if len(objects) != len(museumExhibits) || len(cases) != len(museumScenarios) || len(signatures) < 1700 {
		t.Fatalf("poor corpus reach: %d exhibits, %d scenarios, %d unique cases", len(objects), len(cases), len(signatures))
	}
	t.Logf("%d exhibits, %d case scenarios, %d distinct generated lineups across 1,800 cases", len(objects), len(cases), len(signatures))
}

// Ten end-to-end matches with player-like strategies: some share and solve,
// others hide evidence or guess; the thief attempts misleading accusations.
func TestMidnightMuseumTenSimulatedMatches(t *testing.T) {
	rng := rand.New(rand.NewSource(20270102))
	caught, escaped, ballots, correct, wrong := 0, 0, 0, 0, 0
	for match := 0; match < 10; match++ {
		eng, _ := NewMidnightMuseum(museumPlayers(4+match%5), int64(101+match))
		e := eng.(*midnightMuseum)
		for round := 1; round <= museumRounds; round++ {
			// Alternate collaborative and chaotic tables. Everyone uses real Act
			// calls; incomplete evidence means guesses are sometimes wrong.
			pinned := map[string]bool{}
			for _, p := range e.players {
				if match%3 == 0 || rng.Intn(3) == 0 {
					if err := e.Act(p, Action{Kind: "pin"}); err != nil {
						t.Fatal(err)
					}
					pinned[p] = true
				}
				if rng.Intn(2) == 0 {
					if err := e.Act(p, Action{Kind: "inspect", Choice: []string{"camera", "cabinet", "ledger"}[rng.Intn(3)]}); err != nil {
						t.Fatal(err)
					}
					if err := e.Act(p, Action{Kind: "share_inspection"}); err != nil {
						t.Fatal(err)
					}
				}
				if err := e.Act(p, Action{Kind: "ready"}); err != nil {
					t.Fatal(err)
				}
			}
			if !e.Ready() {
				t.Fatal("investigation not ready")
			}
			e.Advance()
			for _, p := range e.players {
				// Reason over suspect/object pairs from the visible board and own
				// private report. A candidate's planted report is never treated as
				// trustworthy. A shared station can authenticate the disputed register.
				records := map[string]bool{}
				for _, b := range e.board {
					if b.Kind == "inspection" {
						records[e.inspected[b.Player]] = true
					}
				}
				if e.inspected[p] != "" {
					records[e.inspected[p]] = true
				}
				choices := []museumBallot{}
				for _, other := range e.players {
					if p == other || records["camera"] && other == e.verifiedAlibi {
						continue
					}
					for _, x := range e.exhibits {
						if records["cabinet"] && x.ID == e.verifiedExhibit {
							continue
						}
						valid := true
						for author, ev := range e.evidence {
							if author != other && (author == p || pinned[author]) && (ev.Alibi == other || ev.Excluded == x.ID) {
								valid = false
								break
							}
						}
						if valid {
							choices = append(choices, museumBallot{other, x.ID})
						}
					}
				}
				if len(choices) == 0 || match%3 == 2 {
					choices = nil
					for _, other := range e.players {
						if other != p {
							for _, x := range e.exhibits {
								choices = append(choices, museumBallot{other, x.ID})
							}
						}
					}
				}
				ballot := choices[rng.Intn(len(choices))]
				suspect, object := ballot.Suspect, ballot.Object

				if err := e.Act(p, Action{Kind: "vote", Choices: []string{suspect, object}}); err != nil {
					t.Fatal(err)
				}
				ballots++
				if p != e.thief {
					if suspect == e.thief {
						correct++
					} else {
						wrong++
					}
				}
			}
			if !e.Ready() {
				t.Fatal("ballots missing")
			}
			e.Advance()
			if e.caught {
				caught++
			} else {
				escaped++
			}
			for p, score := range e.scores {
				if score < 0 || score > round*150 {
					t.Fatal("score bound", p, score)
				}
			}
			e.Advance()
		}
		if e.phase != "done" {
			t.Fatal("match incomplete")
		}
	}
	if caught == 0 || escaped == 0 || correct == 0 || wrong == 0 {
		t.Fatal("simulation lacked outcome variation")
	}
	t.Logf("10 complete matches: 30 cases, %d actual ballots, %d caught / %d escapes, %d correct / %d wrong witness accusations", ballots, caught, escaped, correct, wrong)
}

func museumHypotheses(e *midnightMuseum) []museumBallot {
	out := []museumBallot{}
	for _, suspect := range e.players {
		pSeen := map[string]bool{}
		xSeen := map[string]bool{}
		for author, ev := range e.evidence {
			if author != suspect {
				pSeen[ev.Alibi] = true
				xSeen[ev.Excluded] = true
			}
		}
		if pSeen[suspect] || len(pSeen) != len(e.players)-1 || len(xSeen) != len(e.exhibits)-1 {
			continue
		}
		for _, x := range e.exhibits {
			if !xSeen[x.ID] {
				out = append(out, museumBallot{suspect, x.ID})
			}
		}
	}
	return out
}

func TestMuseumForgedRegisterReconnectAndInvalidText(t *testing.T) {
	eng, _ := NewMidnightMuseum(museumPlayers(6), 88)
	e := eng.(*midnightMuseum)
	for i := 0; i < 3; i++ {
		e.Advance()
	}
	if !e.forged || len(museumHypotheses(e)) != 2 {
		t.Fatal("forged case absent")
	}
	honest := e.verifiedAlibi
	if e.evidence[honest].Alibi != honest || e.evidence[e.thief].Alibi != e.thief {
		t.Fatal("self backed reports not balanced")
	}
	before := e.Snapshot(honest)
	for _, text := range []string{"‍​", "\x00x", strings.Repeat("a", 161), strings.Repeat("界", 100)} {
		if e.Act(honest, Action{Kind: "statement", Text: text}) == nil {
			t.Fatal("invalid invisible/control/oversized statement")
		}
	}
	if !reflect.DeepEqual(before, e.Snapshot(honest)) {
		t.Fatal("invalid input mutated state")
	}
	if err := e.Act(honest, Action{Kind: "inspect", Choice: "camera"}); err != nil {
		t.Fatal(err)
	}
	own := e.Snapshot(honest)
	if own.Data["inspect_result"] != e.stationReports["camera"] || own.Data["inspect_used"] != true {
		t.Fatal("reconnect lost verification")
	}
	for _, p := range e.players {
		if p != honest && e.Snapshot(p).Data["inspect_result"] != "" {
			t.Fatal("inspection leaked")
		}
	}
	if _, ok := e.Snapshot("").Data["inspect_result"]; ok {
		t.Fatal("spectator inspection leak")
	}
	if e.Act(honest, Action{Kind: "share_inspection"}) != nil {
		t.Fatal("share failed")
	}
	public := e.Snapshot("").Data["board"].([]museumStatement)
	if len(public) != 1 || public[0].Text != e.stationReports["camera"] {
		t.Fatal("public share missing")
	}
}
