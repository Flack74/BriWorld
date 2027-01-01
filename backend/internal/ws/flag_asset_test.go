package ws

import (
	"bytes"
	"encoding/json"
	"image/png"
	"os"
	"strings"
	"testing"
)

func TestBundledFlagCoversEveryQuizCountry(t *testing.T) {
	raw, err := os.ReadFile("../../static/world.json")
	if err != nil {
		t.Fatal(err)
	}
	var countries map[string]string
	if err = json.Unmarshal(raw, &countries); err != nil {
		t.Fatal(err)
	}
	for key := range countries {
		data, err := roundFlagBytes(strings.ToLower(key))
		if err != nil {
			t.Fatalf("%s: %v", key, err)
		}
		cfg, err := png.DecodeConfig(bytes.NewReader(data))
		if err != nil || cfg.Width < 1 || cfg.Height < 1 {
			t.Fatalf("bad flag %s: %v", key, err)
		}
	}
	if len(countries) < 190 {
		t.Fatalf("unexpected country count: %d", len(countries))
	}
}
