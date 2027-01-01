package game

import (
	"math/rand"
	"testing"
)

func setupGameData(t *testing.T) {
	t.Helper()

	if err := Data.LoadCountries("../../static/world.json"); err != nil {
		t.Fatal(err)
	}
	if err := Data.LoadBorders("../../static/borders.json"); err != nil {
		t.Fatal(err)
	}
	if err := Data.LoadSilhouettes("../../static/silhouettes.json"); err != nil {
		t.Fatal(err)
	}
	buildIndexes()
	Data.Rng = rand.New(rand.NewSource(42))
	if len(Data.Borders) == 0 || len(Data.Silhouettes) == 0 {
		t.Fatal("Missing required game dataset")
	}

}

func TestGenerateQuestion(t *testing.T) {
	setupGameData(t)

	tests := []struct {
		name    string
		mode    string
		wantErr bool
	}{
		{"flag quiz mode", "FLAG_QUIZ", false},
		{"flag mode", "FLAG", false},
		{"silhouette mode", "SILHOUETTE", false},
		{"retired emoji", "EMOJI", true},
		{"border logic mode", "BORDER_LOGIC", false},
		{"world map mode", "WORLD_MAP", false},
		{"retired last standing", "LAST_STANDING", true},
		{"unknown mode rejected", "UNKNOWN", true},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {

			usedCountries := make(map[string]bool)

			question, err := Data.GenerateQuestion(tt.mode, usedCountries)

			if (err != nil) != tt.wantErr {
				t.Fatalf("GenerateQuestion() error = %v, wantErr %v", err, tt.wantErr)
			}

			if tt.wantErr {
				if question != nil {
					t.Fatal("retired mode generated a question")
				}
				return
			}
			if question == nil {
				t.Fatal("GenerateQuestion() returned nil question")
			}

			if question.CountryCode == "" {
				t.Error("Question has empty country code")
			}

			if question.CountryName == "" {
				t.Error("Question has empty country name")
			}

			if question.Type == "" {
				t.Error("Question has empty type")
			}
		})
	}
}

func TestGenerateQuestionUsedCountries(t *testing.T) {
	setupGameData(t)

	usedCountries := make(map[string]bool)

	for i := 0; i < 10; i++ {

		q, err := Data.GenerateQuestion("FLAG_QUIZ", usedCountries)
		if err != nil {
			t.Fatalf("GenerateQuestion failed: %v", err)
		}

		if usedCountries[q.CountryCode] {
			t.Fatalf("Country %s was reused", q.CountryCode)
		}

		usedCountries[q.CountryCode] = true
	}

	if len(usedCountries) != 10 {
		t.Fatalf("Expected 10 unique countries, got %d", len(usedCountries))
	}
}

func TestGenerateQuestionAllCountriesUsed(t *testing.T) {
	setupGameData(t)

	usedCountries := make(map[string]bool)

	for code := range Data.Countries {
		usedCountries[code] = true
	}

	_, err := Data.GenerateQuestion("FLAG_QUIZ", usedCountries)

	if err == nil {
		t.Fatal("Expected error when all countries used")
	}
}

func TestGenerateQuestionTypes(t *testing.T) {
	setupGameData(t)

	tests := []struct {
		mode         string
		expectedType string
	}{
		{"FLAG_QUIZ", "flag"},
		{"FLAG", "flag"},
		{"SILHOUETTE", "silhouette"},

		{"BORDER_LOGIC", "border"},
		{"WORLD_MAP", "map"},
	}

	for _, tt := range tests {

		t.Run(tt.mode, func(t *testing.T) {

			q, err := Data.GenerateQuestion(tt.mode, make(map[string]bool))
			if err != nil {
				t.Fatalf("GenerateQuestion failed: %v", err)
			}

			if q.Type != tt.expectedType {
				t.Fatalf("Expected type %s got %s", tt.expectedType, q.Type)
			}

		})
	}
}

func TestGenerateQuestionBorderMode(t *testing.T) {
	setupGameData(t)

	var q *Question
	var err error

	for range 20 {

		q, err = Data.GenerateQuestion("BORDER_LOGIC", make(map[string]bool))

		if err == nil && len(q.Neighbors) > 0 {
			break
		}
	}

	if err != nil {
		t.Fatalf("Could not generate border question: %v", err)
	}

	if len(q.Neighbors) == 0 {
		t.Fatal("Border question has no neighbors")
	}
}

func BenchmarkGenerateQuestion(b *testing.B) {

	if err := LoadStaticData(); err != nil {
		b.Skip("Static data not available")
	}

	usedCountries := make(map[string]bool)

	b.ResetTimer()

	for i := 0; i < b.N; i++ {
		Data.GenerateQuestion("FLAG_QUIZ", usedCountries)
	}
}

func TestUniqueBorderCluesAcrossAllEligibleCountries(t *testing.T) {
	setupGameData(t)
	counts := map[string]int{}
	for code := range Data.Countries {
		n := Data.borderClue(code)
		if len(n) > 0 {
			counts[borderSignature(n)]++
		}
	}
	used := map[string]bool{}
	for {
		q, err := Data.GenerateQuestion("BORDER_LOGIC", used)
		if err != nil {
			break
		}
		if used[q.CountryCode] {
			t.Fatal("reused question")
		}
		if counts[borderSignature(q.Neighbors)] != 1 {
			t.Fatalf("ambiguous border question: %s", q.CountryCode)
		}
		used[q.CountryCode] = true
	}
	if len(used) < 100 {
		t.Fatalf("unexpectedly small eligible border pool: %d", len(used))
	}
	for _, code := range []string{"NP", "BT", "SM", "VA", "TL", "PG", "YE", "AE"} {
		if used[code] {
			t.Errorf("ambiguous question was served: %s", code)
		}
	}
}
func TestClassicModesExhaustionAndChoiceIntegrity(t *testing.T) {
	setupGameData(t)
	for _, mode := range []string{"FLAG", "SILHOUETTE"} {
		used := map[string]bool{}
		for {
			q, err := Data.GenerateQuestion(mode, used)
			if err != nil {
				break
			}
			if used[q.CountryCode] {
				t.Fatal("duplicate prompt")
			}
			used[q.CountryCode] = true
			if len(q.Options) != 4 {
				t.Fatalf("missing options for %s", mode)
			}
			unique := map[string]bool{}
			for _, option := range q.Options {
				if unique[option] {
					t.Fatal("duplicate options")
				}
				unique[option] = true
			}
			if !unique[q.CountryName] {
				t.Fatal("correct option missing")
			}
			if mode == "SILHOUETTE" && q.Silhouette == "" {
				t.Fatal("missing silhouette")
			}
		}
		if len(used) < 100 {
			t.Fatalf("too few candidates for %s: %d", mode, len(used))
		}
	}
}
func TestOnlyFourClassicModesRegistered(t *testing.T) {
	if len(AllModes()) != 4 {
		t.Fatalf("expected four classic modes, got %v", AllModes())
	}
	for _, mode := range []string{"CAPITAL_RUSH", "EMOJI", "LAST_STANDING", "TEAM_BATTLE", "AUDIO", "UNKNOWN"} {
		if IsValidMode(mode) {
			t.Errorf("retired/unknown mode accepted: %s", mode)
		}
	}
}
