package ws

import (
	"testing"
	"time"
)

func TestPartySeedVariesAndDailyStable(t *testing.T) {
	now := time.Date(2027, 1, 2, 0, 0, 0, 0, time.UTC)
	seen := map[int64]bool{}
	for i := 0; i < 256; i++ {
		seed, err := partySeed("MIDNIGHT_MUSEUM", now)
		if err != nil || seen[seed] {
			t.Fatalf("random seed failure at %d", i)
		}
		seen[seed] = true
	}
	a, _ := partySeed("DAILY_CIRCUIT", now)
	b, _ := partySeed("DAILY_CIRCUIT", now.Add(23*time.Hour))
	c, _ := partySeed("DAILY_CIRCUIT", now.Add(24*time.Hour))
	if a != b || a == c {
		t.Fatal("daily challenge should remain UTC stable")
	}
}
