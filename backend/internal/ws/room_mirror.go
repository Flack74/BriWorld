package ws

import (
	"context"
	"log"
	"time"
)

// Redis is a best-effort cache/mirror; the room's authoritative state is held
// in memory. Network latency and Redis outages must not stop the room event
// loop, postpone timer ticks or delay successful actions. One bounded worker
// per used room preserves ordering without creating a goroutine per update.
const roomMirrorCapacity = 64
const roomMirrorTimeout = 2 * time.Second

func (r *Room) queueMirror(op func(context.Context)) bool {
	if op == nil || r.ctx.Err() != nil {
		return false
	}
	r.mirrorOnce.Do(func() {
		r.mirrorQueue = make(chan func(context.Context), roomMirrorCapacity)
		r.mirrorDone = make(chan struct{})
		r.mirrorStarted.Store(true)
		go func() {
			defer close(r.mirrorDone)
			for {
				select {
				case <-r.ctx.Done():
					return
				case op := <-r.mirrorQueue:
					if r.ctx.Err() != nil {
						return
					}
					ctx, cancel := context.WithTimeout(r.ctx, roomMirrorTimeout)
					op(ctx)
					cancel()
				}
			}
		}()
	})
	if r.ctx.Err() != nil {
		return false
	}
	select {
	case r.mirrorQueue <- op:
		return true
	default:
		// Avoid unbounded memory or one noisy log line per dropped cache operation.
		dropped := r.mirrorDrops.Add(1)
		if dropped == 1 || dropped&(dropped-1) == 0 {
			log.Printf("Room %s Redis mirror backlog, %d dropped cache updates", r.ID, dropped)
		}
		return false
	}
}

// On room teardown, cancel first, then allow the in-flight mirror operation
// to finish before deleting keys. Redis operations have deadlines and all keys
// expire as a fallback if cleanup cannot reach the cache.
func (r *Room) awaitMirrorStop() {
	if !r.mirrorStarted.Load() {
		return
	}
	select {
	case <-r.mirrorDone:
	case <-time.After(roomMirrorTimeout):
	}
}
