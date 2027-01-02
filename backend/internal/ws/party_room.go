package ws

import (
	"briworld/internal/domain"
	"briworld/internal/party"
	"crypto/rand"
	"encoding/binary"
	"encoding/json"
	"errors"
	"math"
	"sort"
	"time"
)

var partyModes = map[string]func([]string, int64) (party.Engine, error){
	"ATLAS_DISPATCH":    party.NewAtlasDispatch,
	"SIGNAL_GARDEN":     party.NewSignalGarden,
	"PASSPORT_MARKET":   party.NewPassportMarket,
	"CASEBOOK":          party.NewCasebook,
	"SPLIT_DECISION":    party.NewSplitDecision,
	"DAILY_CIRCUIT":     party.NewDailyCircuit,
	"SKETCH_RELAY":      party.NewSketchRelay,
	"ROOM_SERVICE":      party.NewRoomService,
	"SNAPSHOT_SWITCH":   party.NewSnapshotSwitch,
	"COURT_OF_NONSENSE": party.NewCourtOfNonsense,
	"MIDNIGHT_MUSEUM":   party.NewMidnightMuseum,
	"GHOSTLIGHT_HOTEL":  party.NewGhostlightHotel,
	"CRITTER_COUTURE":   party.NewCritterCouture,
	"TUMBLEWOOD":        party.NewTumblewood,
	"CLOUDHOP_CREW":     party.NewCloudhopCrew,
}

func IsPartyMode(mode string) bool { _, ok := partyModes[mode]; return ok }
func IsSupportedMode(mode, roomType string) bool {
	switch mode {
	case "FLAG", "WORLD_MAP", "SILHOUETTE", "BORDER_LOGIC", "ATLAS_DISPATCH", "SIGNAL_GARDEN", "PASSPORT_MARKET", "CASEBOOK", "CRITTER_COUTURE", "TUMBLEWOOD", "CLOUDHOP_CREW":
		return roomType == "SINGLE" || roomType == "PRIVATE" || roomType == "PUBLIC"
	case "SPLIT_DECISION", "SKETCH_RELAY", "ROOM_SERVICE", "SNAPSHOT_SWITCH", "COURT_OF_NONSENSE", "MIDNIGHT_MUSEUM", "GHOSTLIGHT_HOTEL":
		return roomType == "PRIVATE" || roomType == "PUBLIC"
	case "DAILY_CIRCUIT":
		return roomType == "SINGLE"
	}
	return false
}

// Use an unpredictable seed for private roles, hidden solutions and replay variety.
// Daily Circuit is the one intentionally deterministic public daily challenge.
func partySeed(mode string, now time.Time) (int64, error) {
	if mode == "DAILY_CIRCUIT" {
		return now.UTC().Truncate(24 * time.Hour).Unix(), nil
	}
	var raw [8]byte
	if _, err := rand.Read(raw[:]); err != nil {
		return 0, err
	}
	return int64(binary.LittleEndian.Uint64(raw[:])), nil
}

func (r *Room) startParty() {
	r.mu.Lock()
	if r.GameState.Status != domain.RoomInProgress || r.partyEngine != nil || r.isCleanedUp {
		r.mu.Unlock()
		return
	}
	// StartGame froze the roster under the room mutex. A browser switching
	// from lobby to arena can disconnect before this goroutine runs.
	players := make([]string, 0, len(r.GameState.Scores))
	for name := range r.GameState.Scores {
		players = append(players, name)
	}
	sort.Strings(players)
	mode := r.GameState.GameMode
	seed, seedErr := partySeed(mode, time.Now())
	newEngine, ok := partyModes[mode]
	if !ok {
		r.mu.Unlock()
		return
	}
	var e party.Engine
	err := seedErr
	if err == nil {
		e, err = newEngine(players, seed)
	}
	if err != nil {
		r.GameState.Status = domain.RoomWaiting
		var owner *Client
		for c := range r.Clients {
			if c.Username == r.Owner {
				owner = c
				break
			}
		}
		r.mu.Unlock()
		if owner != nil {
			r.SendToClient(owner, "start_game_error", map[string]string{"error": err.Error()})
		}
		r.BroadcastRoomUpdate()
		r.BroadcastStateSnapshot()
		return
	}
	r.partyEngine = e
	ep, complete := r.partyPhaseLocked()
	r.mu.Unlock()
	if complete {
		r.EndGame()
		return
	}
	r.BroadcastStateSnapshot()
	go r.partyTimer(ep)
}

// partyPhaseLocked synchronizes score/status and sends each participant a
// separate snapshot. A room-wide broadcast must never contain private data.
func (r *Room) partyPhaseLocked() (uint64, bool) {
	view := r.partyEngine.Snapshot("")
	r.roundEpoch++
	r.partyVersion = 0
	r.GameState.CurrentRound = view.Round
	r.GameState.TotalRounds = view.Total
	r.GameState.RoundActive = view.Phase == "playing"
	r.GameState.Scores = cloneStringIntMap(view.Scores)
	r.GameState.Question = nil
	duration := r.partyEngine.Duration()
	if duration < time.Second {
		duration = time.Second
	}
	if duration > 3*time.Minute {
		duration = 3 * time.Minute
	}
	if view.Phase == "done" {
		duration = 0
	}
	r.partyDeadline = time.Now().Add(duration)
	r.GameState.TimeRemaining = int(math.Ceil(duration.Seconds()))
	r.GameState.RoundTimeLimit = r.GameState.TimeRemaining
	r.sendPartyStateLocked()
	return r.roundEpoch, view.Phase == "done"
}

func (r *Room) sendPartyStateLocked() {
	if r.partyEngine == nil {
		return
	}
	r.partyVersion++
	for c := range r.Clients {
		r.sendPartyStateToLocked(c)
	}
}
func (r *Room) sendPartyStateToLocked(c *Client) {
	if r.partyEngine == nil {
		return
	}
	viewer := c.Username
	if c.IsSpectator {
		viewer = ""
	}
	view := r.partyEngine.Snapshot(viewer)
	remaining := int(math.Ceil(time.Until(r.partyDeadline).Seconds()))
	if remaining < 0 {
		remaining = 0
	}
	// Serialize synchronously while the engine's state is guarded by the room mutex.
	r.SendToClient(c, "party_state", map[string]any{"round_id": r.roundEpoch, "version": r.partyVersion, "time_remaining": remaining, "state": view})
}
func (r *Room) sendPartyOnJoin(c *Client) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.Clients[c] {
		r.sendPartyStateToLocked(c)
	}
}
func (r *Room) partyTimer(epoch uint64) {
	ticker := time.NewTicker(time.Second)
	defer ticker.Stop()
	for {
		select {
		case <-r.ctx.Done():
			return
		case <-ticker.C:
			r.mu.Lock()
			if r.partyEngine == nil || r.roundEpoch != epoch || r.isCleanedUp || r.GameState.Status != domain.RoomInProgress {
				r.mu.Unlock()
				return
			}
			remaining := int(math.Ceil(time.Until(r.partyDeadline).Seconds()))
			if remaining <= 0 {
				r.mu.Unlock()
				r.advanceParty(epoch)
				return
			}
			r.GameState.TimeRemaining = remaining
			r.mu.Unlock()
			r.BroadcastMessage("timer_update", map[string]any{"round_id": epoch, "time_remaining": remaining})
		}
	}
}
func (r *Room) advanceParty(epoch uint64) {
	r.mu.Lock()
	if r.partyEngine == nil || r.roundEpoch != epoch || r.isCleanedUp || r.GameState.Status != domain.RoomInProgress {
		r.mu.Unlock()
		return
	}
	r.partyEngine.Advance()
	next, done := r.partyPhaseLocked()
	r.mu.Unlock()
	if done {
		r.EndGame()
		return
	}
	r.BroadcastStateSnapshot()
	go r.partyTimer(next)
}

type partyCommand struct {
	RoundID uint64       `json:"round_id"`
	Action  party.Action `json:"action"`
}

func parsePartyCommand(payload any) (partyCommand, error) {
	var cmd partyCommand
	data, err := json.Marshal(payload)
	if err != nil || len(data) > 4096 {
		return cmd, errors.New("Invalid action")
	}
	if err = json.Unmarshal(data, &cmd); err != nil || cmd.RoundID == 0 || len(cmd.Action.Kind) > 40 || len(cmd.Action.Choice) > 160 || len(cmd.Action.Text) > 256 || len(cmd.Action.Choices) > 12 || cmd.Action.Kind == "" {
		return cmd, errors.New("Invalid action")
	}
	for _, v := range cmd.Action.Choices {
		if len(v) > 160 {
			return cmd, errors.New("Invalid action")
		}
	}
	return cmd, nil
}

// Bounded per-player token buckets protect expensive personalized snapshots
// and replay verification from valid-action floods and reconnect spam.
// Called only while holding the room mutex. Names are bounded by memberships.
type partyActionBucket struct {
	Tokens float64
	Last   time.Time
}

func (r *Room) allowArcadeActionLocked(player string, now time.Time) bool {
	if _, arcade := newModeCapacity[r.GameState.GameMode]; !arcade {
		return true
	}
	capacity, rate := 8.0, 5.0
	if r.GameState.GameMode == "CLOUDHOP_CREW" {
		capacity, rate = 2, 1
	}
	if r.partyActionLimits == nil {
		r.partyActionLimits = map[string]partyActionBucket{}
	}
	b, ok := r.partyActionLimits[player]
	if !ok {
		b = partyActionBucket{Tokens: capacity, Last: now}
	}
	elapsed := now.Sub(b.Last).Seconds()
	if elapsed > 0 {
		b.Tokens = math.Min(capacity, b.Tokens+elapsed*rate)
		b.Last = now
	}
	if b.Tokens < 1 {
		r.partyActionLimits[player] = b
		return false
	}
	b.Tokens--
	r.partyActionLimits[player] = b
	return true
}

func (r *Room) HandlePartyAction(c *Client, payload any) {
	cmd, err := parsePartyCommand(payload)
	if err != nil {
		r.SendToClient(c, "party_error", map[string]string{"message": err.Error()})
		return
	}
	r.mu.Lock()
	if r.partyEngine == nil || !r.Clients[c] || c.IsSpectator || r.GameState.Status != domain.RoomInProgress || !r.GameState.RoundActive || r.roundEpoch != cmd.RoundID || !time.Now().Before(r.partyDeadline) || (!c.ExpiresAt.IsZero() && time.Now().After(c.ExpiresAt)) {
		r.mu.Unlock()
		r.SendToClient(c, "party_error", map[string]string{"message": "That round is no longer open."})
		return
	}
	if !r.allowArcadeActionLocked(c.Username, time.Now()) {
		r.mu.Unlock()
		r.SendToClient(c, "party_error", map[string]string{"message": "You're sending actions too quickly. Wait a moment."})
		return
	}
	err = r.partyEngine.Act(c.Username, cmd.Action)
	if err != nil {
		r.mu.Unlock()
		r.SendToClient(c, "party_error", map[string]string{"message": err.Error()})
		return
	}
	ready := r.partyEngine.Ready()
	ep := r.roundEpoch
	r.sendPartyStateLocked()
	r.mu.Unlock()
	if ready {
		r.advanceParty(ep)
	}
}

// CanInviteToRoom returns the current mode only for an authenticated owner
// of a private, waiting room with an available player slot.
func CanInviteToRoom(roomCode, senderID string) (string, bool) {
	if GlobalHub == nil || senderID == "" {
		return "", false
	}
	r := GlobalHub.GetRoom(roomCode)
	if r == nil {
		return "", false
	}
	r.mu.RLock()
	defer r.mu.RUnlock()
	if r.isCleanedUp || r.GameState.RoomType != "PRIVATE" || r.GameState.Status != domain.RoomWaiting {
		return "", false
	}
	count := 0
	ownerOK := false
	for c := range r.Clients {
		if !c.IsSpectator {
			count++
			if c.Username == r.Owner && c.UserID == senderID && (!c.ExpiresAt.IsZero() && time.Now().Before(c.ExpiresAt)) {
				ownerOK = true
			}
		}
	}
	return r.GameState.GameMode, ownerOK && count < getMaxPlayersForMode(r.GameState.GameMode) && IsSupportedMode(r.GameState.GameMode, "PRIVATE")
}
