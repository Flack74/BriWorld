package ws

import (
	"log"
	"sort"
	"time"
)

// A brief disconnect during lobby-to-arena navigation must not silently
// hand the host controls to another player. A real leave transfers immediately;
// an in-progress host that does not reconnect quickly relinquishes the role.
const ownerReconnectGrace = 3 * time.Second

func (r *Room) activeOwnerLocked() bool {
	for c := range r.Clients {
		if c.Username == r.Owner && !c.IsSpectator && !c.PermanentLeave {
			return true
		}
	}
	return false
}
func (r *Room) cancelOwnerTransferLocked() {
	r.ownerTransferGeneration++
	if r.ownerTransferTimer != nil {
		r.ownerTransferTimer.Stop()
		r.ownerTransferTimer = nil
	}
}
func (r *Room) electOwnerLocked() {
	r.cancelOwnerTransferLocked()
	if r.activeOwnerLocked() {
		return
	}
	names := make([]string, 0, len(r.Clients))
	for c := range r.Clients {
		if !c.IsSpectator && !c.PermanentLeave {
			names = append(names, c.Username)
		}
	}
	sort.Strings(names)
	old := r.Owner
	r.Owner = ""
	if len(names) > 0 {
		r.Owner = names[0]
	}
	if r.Owner != old {
		log.Printf("Room %s ownership changed from %q to %q", r.ID, old, r.Owner)
	}
}
func (r *Room) scheduleOwnerTransferLocked(owner string) {
	r.cancelOwnerTransferLocked()
	generation := r.ownerTransferGeneration
	r.ownerTransferTimer = time.AfterFunc(ownerReconnectGrace, func() { r.expireOwnerTransfer(owner, generation) })
}
func (r *Room) expireOwnerTransfer(owner string, generation uint64) {
	r.mu.Lock()
	if r.ctx.Err() != nil || r.isCleanedUp || r.Owner != owner || r.ownerTransferGeneration != generation {
		r.mu.Unlock()
		return
	}
	r.electOwnerLocked()
	r.mu.Unlock()
	r.BroadcastRoomUpdate()
	r.BroadcastStateSnapshot()
}

// A newly admitted active member repairs a lobby stranded with a spectator
// owner or missing owner. An active reconnect cancels the pending handoff.
func (r *Room) reconcileOwnerOnJoinLocked(client *Client) {
	if client.IsSpectator {
		return
	}
	if r.Owner == client.Username {
		r.cancelOwnerTransferLocked()
		return
	}
	if r.activeOwnerLocked() {
		return
	}
	if r.ownerTransferTimer != nil {
		return
	} // brief owner reconnection window
	r.electOwnerLocked()
}
