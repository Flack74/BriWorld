package ws

import (
	"context"
	"testing"
	"time"
)

func TestRoomMirrorNeverBlocksGameOnSlowCache(t *testing.T) {
	r := NewRoom("CACHE-SLOW")
	defer r.cancel()
	began := make(chan struct{})
	proceed := make(chan struct{})
	finished := make(chan struct{})
	if !r.queueMirror(func(ctx context.Context) {
		close(began)
		select {
		case <-proceed:
		case <-ctx.Done():
		}
		close(finished)
	}) {
		t.Fatal("initial mirror not queued")
	}
	select {
	case <-began:
	case <-time.After(time.Second):
		t.Fatal("worker not started")
	}
	// A saturated cache queue must never delay an admitted game action.
	t0 := time.Now()
	for i := 0; i < roomMirrorCapacity; i++ {
		if !r.queueMirror(func(context.Context) {}) {
			t.Fatal("bounded queue filled early")
		}
	}
	if r.queueMirror(func(context.Context) {}) {
		t.Fatal("queue should drop excess")
	}
	if time.Since(t0) > 100*time.Millisecond {
		t.Fatal("cache backpressure blocked game")
	}
	close(proceed)
	<-finished
	r.cancel()
	r.awaitMirrorStop()
	if r.queueMirror(func(context.Context) {}) {
		t.Fatal("room was closed")
	}
}
func TestRoomMirrorPreservesOrderingAndCancellation(t *testing.T) {
	r := NewRoom("CACHE-ORDER")
	defer r.cancel()
	results := make(chan int, 3)
	for i := 0; i < 3; i++ {
		i := i
		r.queueMirror(func(context.Context) { results <- i })
	}
	for i := 0; i < 3; i++ {
		select {
		case n := <-results:
			if n != i {
				t.Fatalf("out of order: %d != %d", n, i)
			}
		case <-time.After(time.Second):
			t.Fatal("missing cache operation")
		}
	}
	started := make(chan struct{})
	cancelled := make(chan struct{})
	r.queueMirror(func(ctx context.Context) { close(started); <-ctx.Done(); close(cancelled) })
	<-started
	r.cancel()
	select {
	case <-cancelled:
	case <-time.After(time.Second):
		t.Fatal("worker did not see cancellation")
	}
	r.awaitMirrorStop()
}
