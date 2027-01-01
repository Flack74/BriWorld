package party

import (
	"reflect"
	"testing"
	"time"
)

func TestDailyCircuitSinglePlayerAndDeterminism(t *testing.T) {
	for _, p := range [][]string{nil, {"a", "b"}, {""}} {
		if _, err := NewDailyCircuit(p, 1); err == nil {
			t.Fatalf("accepted invalid players %v", p)
		}
	}
	seed := time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC).Unix()
	a, _ := NewDailyCircuit([]string{"Alice"}, seed)
	b, _ := NewDailyCircuit([]string{"Bob"}, seed)
	for i, kind := range []string{"flag", "map", "deduction"} {
		sa, sb := a.Snapshot("Alice"), b.Snapshot("Bob")
		if !reflect.DeepEqual(sa.Data, sb.Data) || sa.Round != i+1 || sa.Data["kind"] != kind || sa.Data["challenge_id"] != "2027-01-01" {
			t.Fatalf("incorrect deterministic stage: %+v / %+v", sa, sb)
		}
		for _, key := range []string{"correct_answer", "explanation", "my_answer"} {
			if _, ok := sa.Data[key]; ok {
				t.Fatalf("playing snapshot leaked %s", key)
			}
		}
		a.Advance()
		b.Advance()
		a.Advance()
		b.Advance()
	}
	if a.Snapshot("Alice").Phase != "done" || a.Duration() != 0 || a.Ready() {
		t.Fatal("daily never finished")
	}
}

func TestDailyCircuitScoringAndHiddenAnswers(t *testing.T) {
	e, err := NewDailyCircuit([]string{"Alice"}, 221)
	if err != nil {
		t.Fatal(err)
	}
	d := e.(*dailyCircuit)
	correct := d.questions[0].answer
	if e.Act("Bob", Action{Kind: "answer", Choice: correct}) == nil {
		t.Fatal("accepted nonmember")
	}
	if e.Act("Alice", Action{Kind: "answer", Choice: "Not valid"}) == nil {
		t.Fatal("accepted invalid answer")
	}
	if e.Act("Alice", Action{Kind: "peek", Choice: correct}) == nil {
		t.Fatal("accepted invalid action")
	}
	if err := e.Act("Alice", Action{Kind: "answer", Choice: correct}); err != nil {
		t.Fatal(err)
	}
	if e.Act("Alice", Action{Kind: "answer", Choice: correct}) == nil {
		t.Fatal("accepted duplicate")
	}
	if !e.Ready() || e.Snapshot("Alice").Data["my_answer"] != correct {
		t.Fatal("lock not reflected")
	}
	spectator := e.Snapshot("Bob")
	if _, ok := spectator.Data["my_answer"]; ok {
		t.Fatal("own answer leaked")
	}
	if _, ok := spectator.Data["correct_answer"]; ok {
		t.Fatal("correct answer leaked")
	}
	e.Advance()
	s := e.Snapshot("Alice")
	if s.Phase != "reveal" || s.Scores["Alice"] != 100 || s.Data["correct_answer"] != correct {
		t.Fatalf("bad reveal: %+v", s)
	}
	res := s.Data["results"].([]dailyResult)
	if len(res) != 1 || !res[0].Correct || res[0].Points != 100 {
		t.Fatalf("bad result %+v", res)
	}
	// Snapshot options and scores must be copies.
	s.Scores["Alice"] = 999
	s.Data["options"].([]string)[0] = "corrupted"
	if e.Snapshot("Alice").Scores["Alice"] != 100 || e.Snapshot("Alice").Data["options"].([]string)[0] == "corrupted" {
		t.Fatal("snapshot mutable")
	}
	e.Advance()
	for _, opt := range d.questions[1].options {
		if opt != d.questions[1].answer {
			if err := e.Act("Alice", Action{Kind: "answer", Choice: opt}); err != nil {
				t.Fatal(err)
			}
			break
		}
	}
	e.Advance()
	if s = e.Snapshot("Alice"); s.Scores["Alice"] != 100 || s.Data["results"].([]dailyResult)[1].Correct {
		t.Fatal("wrong answer scored")
	}
	e.Advance()
	e.Advance() // final stage timeout
	s = e.Snapshot("Alice")
	if !s.Data["results"].([]dailyResult)[2].TimedOut || s.Scores["Alice"] != 100 {
		t.Fatalf("incorrect timeout result %+v", s)
	}
	e.Advance()
	if s = e.Snapshot("Alice"); s.Phase != "done" || len(s.Data["results"].([]dailyResult)) != 3 {
		t.Fatalf("wrong final scorecard %+v", s)
	}
}

func TestDailyCircuitQuestionPacks(t *testing.T) {
	for _, pool := range [][]dailyQuestion{dailyFlagQuestions, dailyLocationQuestions, dailyDeductionQuestions} {
		if len(pool) < 10 {
			t.Fatal("too few daily questions")
		}
		for _, q := range pool {
			if len(q.options) != 4 || q.prompt == "" || q.explanation == "" {
				t.Fatalf("invalid question %+v", q)
			}
			seen := map[string]bool{}
			for _, opt := range q.options {
				if opt == "" || seen[opt] {
					t.Fatalf("invalid duplicate/empty option %+v", q)
				}
				seen[opt] = true
			}
			if !seen[q.answer] {
				t.Fatalf("answer not in options %+v", q)
			}
			if q.kind == "flag" && (q.flag == nil || len(q.flag.Colors) < 2 || q.flag.Description == "") {
				t.Fatalf("bad flag %+v", q)
			}
			if q.kind == "map" && (q.location == nil || q.location.Lat < -90 || q.location.Lat > 90 || q.location.Lon < -180 || q.location.Lon > 180) {
				t.Fatalf("bad coordinates %+v", q)
			}
		}
	}
}
