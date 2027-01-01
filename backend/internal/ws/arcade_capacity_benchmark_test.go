package ws

import (
	"briworld/internal/party"
	"encoding/json"
	"fmt"
	"strings"
	"testing"
)

// Measures the actual hot path of individualized snapshot generation and
// encoding, not browser rendering. The 20-room scenario represents 160 active
// players to demonstrate how update work scales. Real socket admission and
// privacy tests are separate; this is not a claim of deployment capacity.
func BenchmarkArcadePersonalizedSnapshots(b *testing.B) {
	for _, mode := range []string{"SKETCH_RELAY", "ROOM_SERVICE", "MIDNIGHT_MUSEUM", "GHOSTLIGHT_HOTEL", "CRITTER_COUTURE", "CLOUDHOP_CREW"} {
		for _, size := range []int{6, 8} {
			b.Run(fmt.Sprintf("%s/%dplayers", mode, size), func(b *testing.B) {
				players := make([]string, size)
				for i := range players {
					players[i] = fmt.Sprintf("Player-%d", i)
				}
				e, err := partyModes[mode](players, 1)
				if err != nil {
					b.Fatal(err)
				}
				b.ReportAllocs()
				b.ResetTimer()
				for i := 0; i < b.N; i++ {
					for _, p := range players {
						view := e.Snapshot(p)
						if _, err := json.Marshal(map[string]any{"round_id": 12, "version": i, "time_remaining": 30, "state": view}); err != nil {
							b.Fatal(err)
						}
					}
				}
			})
		}
	}
}

func BenchmarkFilledSketchGallery(b *testing.B) {
	for _, size := range []int{6, 8} {
		b.Run(fmt.Sprint(size), func(b *testing.B) {
			names := make([]string, size)
			for i := range names {
				names[i] = fmt.Sprintf("Guest-%d", i)
			}
			e, err := party.NewSketchRelay(names, 1)
			if err != nil {
				b.Fatal(err)
			}
			parts := make([]string, 6)
			for i := range parts {
				parts[i] = strings.Repeat("J", 128)
			}
			for step := 0; step < 4; step++ {
				for _, name := range names {
					action := party.Action{Kind: "draw", Choices: parts}
					if step%2 == 1 {
						action = party.Action{Kind: "caption", Text: strings.Repeat("A mysterious fox. ", 5)}
					}
					if err := e.Act(name, action); err != nil {
						b.Fatal(err)
					}
				}
				e.Advance()
			}
			// Vote-phase payload includes all chains; measure max roster plus spectators.
			var bytes int
			for i := 0; i < 12; i++ {
				viewer := ""
				if i < size {
					viewer = names[i]
				}
				raw, _ := json.Marshal(e.Snapshot(viewer))
				bytes += len(raw)
			}
			b.ReportMetric(float64(bytes), "payload_B/update")
			b.ReportAllocs()
			b.ResetTimer()
			for i := 0; i < b.N; i++ {
				for j := 0; j < 12; j++ {
					viewer := ""
					if j < size {
						viewer = names[j]
					}
					if _, err := json.Marshal(e.Snapshot(viewer)); err != nil {
						b.Fatal(err)
					}
				}
			}
		})
	}
}
