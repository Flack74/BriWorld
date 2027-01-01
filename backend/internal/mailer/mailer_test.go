package mailer

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"testing"
	"time"
)

type roundTripFunc func(*http.Request) (*http.Response, error)

func (f roundTripFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
func response(status int, body string) *http.Response {
	return &http.Response{StatusCode: status, Header: make(http.Header), Body: io.NopCloser(strings.NewReader(body))}
}

func TestBrevoPasswordResetPayload(t *testing.T) {
	m := New("fixture-key", "sender@example.invalid")
	if !m.Enabled() || m.client.Timeout != 10*time.Second {
		t.Fatal("mailer was not configured with a bounded request")
	}
	calls := 0
	m.client.Transport = roundTripFunc(func(r *http.Request) (*http.Response, error) {
		calls++
		if r.Method != "POST" || r.URL.String() != brevoURL || r.Header.Get("api-key") != "fixture-key" || r.Header.Get("Content-Type") != "application/json" {
			t.Fatal("incorrect HTTPS provider request")
		}
		var msg message
		if err := json.NewDecoder(r.Body).Decode(&msg); err != nil {
			t.Fatal(err)
		}
		if msg.Sender.Email != "sender@example.invalid" || msg.Sender.Name != "BriWorld" || len(msg.To) != 1 || msg.To[0].Email != "to@example.invalid" || msg.Subject != "Reset Your BriWorld Password" {
			t.Fatal("invalid email metadata")
		}
		if !strings.Contains(msg.TextContent, "https://bri-world.vercel.app/reset-password?token=fixture") ||
			!strings.Contains(msg.HTMLContent, "https://bri-world.vercel.app/reset-password?token=fixture") ||
			strings.Contains(msg.HTMLContent, "<script>") || !strings.Contains(msg.HTMLContent, "&lt;script&gt;") {
			t.Fatal("invalid or unescaped reset message")
		}
		return response(201, `{"messageId":"fixture"}`), nil
	})
	if err := m.SendPasswordReset("to@example.invalid", "<script>", "https://bri-world.vercel.app/reset-password?token=fixture"); err != nil {
		t.Fatal(err)
	}
	if calls != 1 {
		t.Fatalf("expected one provider request, got %d", calls)
	}
}

func TestDisabledAndInvalidRecipientsNeverSend(t *testing.T) {
	for _, m := range []*Mailer{nil, New("", "sender@example.invalid"), New("key", ""), New("key", "alias <sender@example.invalid>"), New("key", "not-an-email")} {
		if m.Enabled() {
			t.Fatal("invalid config enabled")
		}
		if err := m.SendPasswordReset("to@example.invalid", "qa", "link"); err == nil {
			t.Fatal("disabled mailer reported success")
		}
	}
	m := New("fixture-key", "sender@example.invalid")
	m.client.Transport = roundTripFunc(func(*http.Request) (*http.Response, error) {
		t.Fatal("invalid recipient reached provider")
		return nil, nil
	})
	if err := m.SendPasswordReset("bad\r\nBcc: stolen@example.invalid", "qa", "link"); err == nil {
		t.Fatal("accepted invalid address")
	}
}

func TestProviderFailuresNeverExposeSensitiveResponse(t *testing.T) {
	for _, code := range []int{400, 401, 403, 429, 500, 503, 408} {
		m := New("fixture-key", "sender@example.invalid")
		m.client.Transport = roundTripFunc(func(*http.Request) (*http.Response, error) {
			return response(code, "secret address token and credentials"), nil
		})
		err := m.SendPasswordReset("to@example.invalid", "qa", "https://bri-world.vercel.app/reset-password?token=fixture")
		if err == nil || strings.Contains(err.Error(), "secret") || strings.Contains(err.Error(), "fixture") {
			t.Fatal("provider failure leaked details")
		}
		if errors.Is(err, ErrDeliveryUncertain) != (code >= 500 || code == 408) {
			t.Fatalf("wrong certainty classification for %d", code)
		}
	}
}
func TestProviderRedirectNotFollowed(t *testing.T) {
	m := New("fixture-key", "sender@example.invalid")
	calls := 0
	m.client.Transport = roundTripFunc(func(*http.Request) (*http.Response, error) {
		calls++
		r := response(302, "ignored")
		r.Header.Set("Location", "https://untrusted.example.invalid/collect")
		return r, nil
	})
	if err := m.SendPasswordReset("to@example.invalid", "qa", "link"); err == nil || calls != 1 {
		t.Fatal("redirect followed or accepted")
	}
}

func TestTimeoutIsBoundedAndUncertain(t *testing.T) {
	m := New("fixture-key", "sender@example.invalid")
	m.client.Timeout = 20 * time.Millisecond
	m.client.Transport = roundTripFunc(func(r *http.Request) (*http.Response, error) {
		<-r.Context().Done()
		return nil, context.DeadlineExceeded
	})
	start := time.Now()
	if err := m.SendPasswordReset("to@example.invalid", "qa", "link"); !errors.Is(err, ErrDeliveryUncertain) {
		t.Fatal("timeout was not classified safely")
	}
	if time.Since(start) > time.Second {
		t.Fatal("timeout was not bounded")
	}
}
func TestWelcomeUsesSameProviderAndBoundsCapacity(t *testing.T) {
	m := New("fixture-key", "sender@example.invalid")
	calls := 0
	m.client.Transport = roundTripFunc(func(r *http.Request) (*http.Response, error) {
		calls++
		var msg message
		if err := json.NewDecoder(r.Body).Decode(&msg); err != nil || msg.Subject != "Welcome to BriWorld!" || !strings.Contains(msg.HTMLContent, "&lt;QA&gt;") {
			t.Fatal("welcome mail not correctly escaped")
		}
		return response(201, "{}"), nil
	})
	if err := m.SendWelcome("to@example.invalid", "<QA>"); err != nil {
		t.Fatal(err)
	}
	for i := 0; i < cap(m.welcomeSlots); i++ {
		m.welcomeSlots <- struct{}{}
	}
	if err := m.SendWelcome("to@example.invalid", "qa"); err == nil || calls != 1 {
		t.Fatal("welcome capacity not bounded")
	}
}
