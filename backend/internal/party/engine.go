// Package party contains deterministic, server-authoritative game engines.
// Engines are called under the owning room's mutex; they must never start goroutines,
// access shared mutable state, or expose another participant's private choices.
package party

import "time"

type Action struct {
 Kind string `json:"kind"`
 Choice string `json:"choice,omitempty"`
 Number int `json:"number,omitempty"`
 Choices []string `json:"choices,omitempty"`
 Text string `json:"text,omitempty"`
}

type Snapshot struct {
 Round int `json:"round"`
 Total int `json:"total"`
 Phase string `json:"phase"` // playing, reveal, done
 Title string `json:"title"`
 Instruction string `json:"instruction"`
 Scores map[string]int `json:"scores"`
 Locked []string `json:"locked"` // names only, never hidden selections
 Data map[string]any `json:"data"` // safe for this viewer only
}

type Engine interface {
 Snapshot(viewer string) Snapshot
 Act(player string, action Action) error
 Ready() bool // true only when all required decisions are locked in playing phase
 Advance() // timeout or all ready: playing -> reveal -> next playing or done
 Duration() time.Duration // duration of current phase
}
