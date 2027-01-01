package ws

import "os"

type modeCapacity struct{ MinMultiplayer, MaxPlayers int }

// Existing game capacity remains unchanged. The new engines support larger
// groups, but production stays within its current budget until benchmarked.
// Setting ARCADE_EIGHT_PLAYER_ROOMS=true enables 8 for eligible modes only.
var newModeCapacity = map[string]modeCapacity{
	"SKETCH_RELAY": {2, 8}, "ROOM_SERVICE": {2, 8}, "SNAPSHOT_SWITCH": {2, 8},
	"COURT_OF_NONSENSE": {3, 8}, "MIDNIGHT_MUSEUM": {4, 8}, "GHOSTLIGHT_HOTEL": {4, 8},
	"CRITTER_COUTURE": {2, 8}, "TUMBLEWOOD": {2, 4}, "CLOUDHOP_CREW": {2, 8},
}

func getMaxPlayersForMode(mode string) int {
	if cap, ok := newModeCapacity[mode]; ok {
		if cap.MaxPlayers > 6 && os.Getenv("ARCADE_EIGHT_PLAYER_ROOMS") != "true" {
			return 6
		}
		return cap.MaxPlayers
	}
	return 6
}
func minPlayersForMode(mode, roomType string) int {
	if roomType == "SINGLE" {
		return 1
	}
	if cap, ok := newModeCapacity[mode]; ok {
		return cap.MinMultiplayer
	}
	return 2
}
