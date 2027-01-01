package game

import (
	"errors"
	"sort"
	"strings"
)

type QuestionHints struct {
	Region    string `json:"region,omitempty"`
	Neighbors int    `json:"neighbors,omitempty"`
}

// borderClue returns a sorted, complete, canonical land-neighbor set.
// Exclude records whose country names cannot be resolved instead of showing an
// incomplete list and calling it a complete border puzzle.
func (g *GameData) borderClue(code string) []string {
	code3 := iso2to3[code]
	if code3 == "" {
		code3 = code
	}
	source := g.Borders[code3]
	if len(source) == 0 {
		return nil
	}
	names := g.GetNeighborsForCountry(code)
	if len(names) != len(source) {
		return nil
	}
	sort.Strings(names)
	for i := 1; i < len(names); i++ {
		if names[i] == names[i-1] {
			return nil
		}
	}
	return names
}
func borderSignature(names []string) string {
	cp := append([]string(nil), names...)
	sort.Strings(cp)
	return strings.Join(cp, "|")
}

// Build the candidate pool first: no probabilistic failure near exhaustion,
// no repeat questions, and no inherently ambiguous Border Logic clues.
func (g *GameData) GenerateQuestion(mode string, usedCountries map[string]bool) (*Question, error) {
	if mode == "FLAG_QUIZ" {
		mode = "FLAG"
	}
	if !IsValidMode(mode) {
		return nil, errors.New("unsupported classic game mode")
	}
	borderSets := map[string][]string{}
	counts := map[string]int{}
	if mode == "BORDER_LOGIC" {
		for code := range g.Countries {
			neighbors := g.borderClue(code)
			if len(neighbors) == 0 {
				continue
			}
			borderSets[code] = neighbors
			counts[borderSignature(neighbors)]++
		}
	}
	candidates := make([]string, 0, len(g.Countries))
	for code, name := range g.Countries {
		if name == "" || usedCountries[code] {
			continue
		}
		switch mode {
		case "SILHOUETTE":
			s := g.Silhouettes[code]
			if s == "" || s == "M100,100 L150,100 L150,150 L100,150 Z" {
				continue
			}
		case "BORDER_LOGIC":
			neighbors := borderSets[code]
			if len(neighbors) == 0 || counts[borderSignature(neighbors)] != 1 {
				continue
			}
		}
		candidates = append(candidates, code)
	}
	if len(candidates) == 0 {
		return nil, errors.New("all eligible countries have been used")
	}
	sort.Strings(candidates)
	g.rngMu.Lock()
	index := 0
	if g.Rng != nil {
		index = g.Rng.Intn(len(candidates))
	}
	g.rngMu.Unlock()
	code := candidates[index]
	region := GetRegionForCountry(code)
	if region == "World" {
		region = ""
	}
	q := &Question{CountryCode: code, CountryName: g.Countries[code], TimeLimit: GetDefaultTimeout(mode), Hints: &QuestionHints{Region: region}}
	switch mode {
	case "FLAG":
		q.Type = "flag"
		q.FlagCode = code
		q.Options = g.GenerateAnswerOptions(code, 4)
	case "SILHOUETTE":
		q.Type = "silhouette"
		q.Silhouette = g.Silhouettes[code]
		q.Options = g.GenerateAnswerOptions(code, 4)
	case "BORDER_LOGIC":
		q.Type = "border"
		q.Neighbors = borderSets[code]
		q.Hints.Neighbors = len(q.Neighbors)
	case "WORLD_MAP":
		q.Type = "map"
	}
	return q, nil
}
