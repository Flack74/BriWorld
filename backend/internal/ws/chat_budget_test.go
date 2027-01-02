package ws

import (
	"testing"
	"time"
)

func TestChatBudgetSurvivesSocketReplacement(t *testing.T) {
	r := NewRoom("CHAT-BUDGET")
	defer r.cancel()
	c := &Client{Username: "A", Principal: "guest:stable"}
	at := time.Unix(1, 0)
	r.mu.Lock()
	for i := 0; i < 6; i++ {
		if !r.allowChatLocked(c, at) {
			t.Fatal("burst should permit 6 legitimate sends")
		}
	}
	replacement := &Client{Username: "A", Principal: "guest:stable"}
	if r.allowChatLocked(replacement, at) {
		t.Fatal("reconnect evaded room chat limit")
	}
	if !r.allowChatLocked(replacement, at.Add(500*time.Millisecond)) {
		t.Fatal("rate did not refill")
	}
	if r.allowChatLocked(replacement, at.Add(500*time.Millisecond)) {
		t.Fatal("extra refill")
	}
	r.mu.Unlock()
}
func TestEmojiReactionValidationAndCaps(t *testing.T) {
	for _, s := range []string{"😊", "🏳️‍🌈", "1️⃣", "👨‍👩‍👧‍👦", "🇮🇳", "❤️", "👍🏽"} {
		if !validReactionEmoji(s) {
			t.Errorf("valid emoji rejected: %s", s)
		}
	}
	for _, s := range []string{"", "abc", "hello😀", "123", "\n😊", "\x00", "👨‍👩‍👧‍👦👨‍👩‍👧‍👦"} {
		if validReactionEmoji(s) {
			t.Errorf("invalid emoji accepted: %q", s)
		}
	}
	r := NewRoom("CAP")
	defer r.cancel()
	r.recentChatIDs = []string{"m"}
	for _, s := range []string{"😀", "😁", "😂", "😃", "😄"} {
		r.handleEmojiReaction("A", "REACTION:m:"+s)
	}
	if len(r.GameState.MessageReactions["m"]) != 4 {
		t.Fatal("single user should not fill reaction palette")
	}
	r.handleEmojiReaction("A", "REACTION:m:😀")
	if len(r.GameState.MessageReactions["m"]) != 3 {
		t.Fatal("toggle removal broken")
	}
}
