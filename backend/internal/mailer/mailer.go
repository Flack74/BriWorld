package mailer

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"io"
	"net/http"
	"net/mail"
	"net/url"
	"strings"
	"time"
)

const brevoURL = "https://api.brevo.com/v3/smtp/email"

// HTTP transport ambiguity: the provider may have accepted a message even
// though its response was lost. Recovery keeps that token usable for the
// normal cooldown rather than invalidating a possibly delivered link.
var ErrDeliveryUncertain = errors.New("Brevo delivery outcome unknown")

// RejectedError contains only the provider's HTTP status; no response
// content or user-specific data is retained.
type RejectedError struct{ StatusCode int }

func (e *RejectedError) Error() string {
	return fmt.Sprintf("Brevo rejected email (HTTP %d)", e.StatusCode)
}

type Mailer struct {
	apiKey       string
	from         string
	client       *http.Client
	welcomeSlots chan struct{}
}

func New(apiKey, from string) *Mailer {
	transport := http.DefaultTransport.(*http.Transport).Clone()
	transport.MaxIdleConnsPerHost = 8
	transport.MaxConnsPerHost = 8
	return &Mailer{
		apiKey: strings.TrimSpace(apiKey),
		from:   strings.TrimSpace(from),
		client: &http.Client{
			Transport: transport,
			Timeout:   10 * time.Second,
			// Never forward the API key or reset URL to a redirect destination.
			CheckRedirect: func(*http.Request, []*http.Request) error {
				return http.ErrUseLastResponse
			},
		},
		welcomeSlots: make(chan struct{}, 4),
	}
}

func (m *Mailer) Enabled() bool {
	if m == nil || m.apiKey == "" || m.from == "" {
		return false
	}
	address, err := mail.ParseAddress(m.from)
	return err == nil && address.Address == m.from && address.Name == ""
}

func (m *Mailer) SendPasswordReset(to, username, resetURL string) error {
	subject := "Reset Your BriWorld Password"
	body := fmt.Sprintf(`
<!DOCTYPE html>
<html>
<head>
    <style>
        body { font-family: Arial, sans-serif; background-color: #f5f5f5; }
        .container { max-width: 600px; margin: 0 auto; background-color: white; padding: 20px; border-radius: 8px; }
        .header { color: #333; margin-bottom: 20px; }
        .button { display: inline-block; background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; margin: 20px 0; }
        .footer { color: #666; font-size: 12px; margin-top: 30px; border-top: 1px solid #eee; padding-top: 20px; }
    </style>
</head>
<body>
    <div class="container">
        <h2 class="header">Password Reset Request</h2>
        <p>Hi %s,</p>
        <p>We received a request to reset your BriWorld password. Click the button below to proceed:</p>
        <a href="%s" class="button">Reset Password</a>
        <p>This link expires in 1 hour.</p>
        <p>If you didn't request this, you can safely ignore this email.</p>
        <div class="footer">
            <p>BriWorld - Real-Time Multiplayer Geography Quiz Game</p>
            <p>© 2026 BriWorld. All rights reserved.</p>
        </div>
    </div>
</body>
</html>
	`, html.EscapeString(username), html.EscapeString(resetURL))

	plain := fmt.Sprintf("Hi %s,\n\nReset your BriWorld password: %s\n\nThis link expires in one hour. If you did not request it, ignore this message.", username, resetURL)
	return m.send(to, subject, body, plain)
}

func (m *Mailer) SendWelcome(to, username string) error {
	if !m.Enabled() {
		return errors.New("Brevo email delivery not configured")
	}
	select {
	case m.welcomeSlots <- struct{}{}:
		defer func() { <-m.welcomeSlots }()
	default:
		return errors.New("Welcome email capacity reached")
	}
	subject := "Welcome to BriWorld!"
	body := fmt.Sprintf(`
<!DOCTYPE html>
<html>
<head>
    <style>
        body { font-family: Arial, sans-serif; background-color: #f5f5f5; }
        .container { max-width: 600px; margin: 0 auto; background-color: white; padding: 20px; border-radius: 8px; }
        .header { color: #333; margin-bottom: 20px; }
        .button { display: inline-block; background-color: #28a745; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; margin: 20px 0; }
        .footer { color: #666; font-size: 12px; margin-top: 30px; border-top: 1px solid #eee; padding-top: 20px; }
    </style>
</head>
<body>
    <div class="container">
        <h2 class="header">Welcome to BriWorld, %s!</h2>
        <p>Your account has been successfully created.</p>
        <p>Get ready to test your geography knowledge and compete with players worldwide!</p>
        <a href="https://bri-world.vercel.app" class="button">Start Playing</a>
        <div class="footer">
            <p>BriWorld - Real-Time Multiplayer Geography Quiz Game</p>
            <p>© 2026 BriWorld. All rights reserved.</p>
        </div>
    </div>
</body>
</html>
	`, html.EscapeString(username))

	return m.sendHTML(to, subject, body)
}

func (m *Mailer) SendGameInvite(to, inviterName, roomCode string) error {
	subject := fmt.Sprintf("%s invited you to play BriWorld!", inviterName)
	body := fmt.Sprintf(`
<!DOCTYPE html>
<html>
<head>
    <style>
        body { font-family: Arial, sans-serif; background-color: #f5f5f5; }
        .container { max-width: 600px; margin: 0 auto; background-color: white; padding: 20px; border-radius: 8px; }
        .header { color: #333; margin-bottom: 20px; }
        .button { display: inline-block; background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; margin: 20px 0; }
        .footer { color: #666; font-size: 12px; margin-top: 30px; border-top: 1px solid #eee; padding-top: 20px; }
    </style>
</head>
<body>
    <div class="container">
        <h2 class="header">You're Invited!</h2>
        <p>%s invited you to play BriWorld!</p>
        <p>Room Code: <strong>%s</strong></p>
        <a href="https://bri-world.vercel.app/lobby?room=%s" class="button">Join Game</a>
        <div class="footer">
            <p>BriWorld - Real-Time Multiplayer Geography Quiz Game</p>
            <p>© 2026 BriWorld. All rights reserved.</p>
        </div>
    </div>
</body>
</html>
	`, html.EscapeString(inviterName), html.EscapeString(roomCode), url.QueryEscape(roomCode))

	return m.sendHTML(to, subject, body)
}

func (m *Mailer) SendLeaderboardNotification(to, username string, rank int, points int) error {
	subject := "You're on the BriWorld Leaderboard!"
	body := fmt.Sprintf(`
<!DOCTYPE html>
<html>
<head>
    <style>
        body { font-family: Arial, sans-serif; background-color: #f5f5f5; }
        .container { max-width: 600px; margin: 0 auto; background-color: white; padding: 20px; border-radius: 8px; }
        .header { color: #333; margin-bottom: 20px; }
        .button { display: inline-block; background-color: #ffc107; color: black; padding: 12px 24px; text-decoration: none; border-radius: 4px; margin: 20px 0; }
        .footer { color: #666; font-size: 12px; margin-top: 30px; border-top: 1px solid #eee; padding-top: 20px; }
    </style>
</head>
<body>
    <div class="container">
        <h2 class="header">🏆 Congratulations!</h2>
        <p>Hi %s,</p>
        <p>You've made it to the BriWorld leaderboard!</p>
        <p><strong>Rank:</strong> #%d</p>
        <p><strong>Points:</strong> %d</p>
        <a href="https://bri-world.vercel.app/leaderboard" class="button">View Leaderboard</a>
        <div class="footer">
            <p>BriWorld - Real-Time Multiplayer Geography Quiz Game</p>
            <p>© 2026 BriWorld. All rights reserved.</p>
        </div>
    </div>
</body>
</html>
	`, html.EscapeString(username), rank, points)

	return m.sendHTML(to, subject, body)
}

type address struct {
	Email string `json:"email"`
	Name  string `json:"name,omitempty"`
}
type message struct {
	Sender      address   `json:"sender"`
	To          []address `json:"to"`
	Subject     string    `json:"subject"`
	HTMLContent string    `json:"htmlContent,omitempty"`
	TextContent string    `json:"textContent,omitempty"`
}

func (m *Mailer) send(to, subject, bodyHTML, bodyText string) error {
	if !m.Enabled() {
		return errors.New("Brevo email delivery not configured")
	}
	recipient, err := mail.ParseAddress(to)
	if err != nil || recipient.Address != to || recipient.Name != "" {
		return errors.New("Invalid email recipient")
	}
	payload, err := json.Marshal(message{
		Sender:      address{Email: m.from, Name: "BriWorld"},
		To:          []address{{Email: to}},
		Subject:     subject,
		HTMLContent: bodyHTML,
		TextContent: bodyText,
	})
	if err != nil {
		return errors.New("Could not encode email")
	}
	req, err := http.NewRequest(http.MethodPost, brevoURL, bytes.NewReader(payload))
	if err != nil {
		return errors.New("Could not create email request")
	}
	req.Header.Set("api-key", m.apiKey)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	resp, err := m.client.Do(req)
	if err != nil {
		// A raw HTTP error may expose request details; don't return or log it.
		return ErrDeliveryUncertain
	}
	defer resp.Body.Close()
	// Never expose provider response body, address, credentials or reset URL.
	_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 4096))
	if resp.StatusCode >= 200 && resp.StatusCode < 300 {
		return nil
	}
	if resp.StatusCode >= 500 || resp.StatusCode == http.StatusRequestTimeout {
		return fmt.Errorf("%w (HTTP %d)", ErrDeliveryUncertain, resp.StatusCode)
	}
	return &RejectedError{StatusCode: resp.StatusCode}
}

func (m *Mailer) sendHTML(to, subject, body string) error {
	return m.send(to, subject, body, "")
}

func (m *Mailer) SendPlainText(to, subject, body string) error {
	return m.send(to, subject, "", body)
}
