# BriWorld
BriWorld is a browser party arcade with geography, social deduction, creative games and animated arcade worlds. Play solo, create a private room with friends, or join a public room. The Go server owns match state, scoring, hidden choices, and phase transitions; React renders each player's state.

## Play

| Game | Format | What you do |
|---|---|---|
| World Map | Solo / 2–6 | Untimed solo exploration or a three-minute multiplayer territory race. |
| Flag Quiz | Solo / 2–6 | Identify flags; all players can answer, with a bounded speed bonus. Typed or multiple-choice answers in all room types; solo-only practice clues. |
| Silhouette | Solo / 2–6 | Identify a country from its outline. |
| Border Logic | Solo / 2–6 | Deduce a country from an unambiguous neighbor set. |
| Atlas Dispatch | Solo / 2–6 | Share private route information, vote on viable routes and solve seeded mission variations. |
| Signal Garden | Solo / 2–6 | Lock connected matching tiles in a changing 6×6 board; collisions split points. Solo rounds feature a bonus symbol. |
| Passport Market | Solo / 2–6 | Reserve country cards to fulfill a secret travel contract within a limited budget. |
| The Casebook | Solo / 2–6 | Inspect private evidence and resolve a uniquely solvable logic puzzle. |
| Split Decision | 2–6 | Vote privately and predict the other players' distribution; reveal together. |
| Atlas Daily Circuit | Solo | Three daily, UTC-seeded geography puzzles and a shareable scorecard. |

| Sketch Relay | 2–6* | Draw and caption alternating parts of a relay; reveal and vote on the funniest transformation. |
| Room Service | 2–6* | Communicate ingredient requests, dispatch portions and serve coordinated orders. |
| Snapshot Switch | 2–6* | Remember illustrated scenes, spot changes, pin a clue and lock observations. |
| Court of Nonsense | 3–6* | Present ridiculous fictional arguments, then vote as rotating jurors. |
| Midnight Museum | 4–6* | Share private witness clues, investigate exhibits and vote for the thief and object. |
| Ghostlight Hotel | 4–6* | Coordinate service moves across a haunted 3D hotel while exposing a secret prankster. |
| Critter Couture | Solo / 2–6* | Customize an original animated 3D critter for a brief and vote on the runway. |
| Tumblewood | Solo / 2–4 | Plan paths and themed habitats for animal visitors in a miniature 3D park. |
| Cloudhop Crew | Solo / 2–6* | Complete seeded 2.5D obstacle races; server verifies bounded input replays, not submitted scores. |

*New party/arcade engines support eight-player test rooms through the explicit server-side `ARCADE_EIGHT_PLAYER_ROOMS=true` feature gate. Default remains six on current infrastructure; Tumblewood remains four.*


Friends: registered accounts can look up an exact username, request/accept friendship, manage blocks, and invite accepted friends from a private waiting room. Invitations expire in ten minutes; the room code is returned only to the intended recipient on acceptance. No voice chat.

Retired games have been removed from the active engine and selection flow; historical account data is retained. Solo and new experimental games are casual and don't increase competitive rating during the initial playtesting period.

## Architecture
Read the current [Understanding BriWorld architecture guide](UNDERSTANDING_BRIWORLD.md) for the runtime, protocol, trust boundaries and release checklist.

- Go 1.25 / Fiber / WebSocket, GORM + PostgreSQL, optional Redis runtime support.
- React + TypeScript + Vite, lazy-loaded page and game components, responsive light/dark arena.
- `backend/internal/game`: classic geography data and puzzle generation.
- `backend/internal/party`: deterministic game engines; snapshots are viewer-specific.
- `backend/internal/ws`: verified guest/account identity, bounded queues and messages, room membership, server round IDs, timers, and per-viewer party snapshots.
- `backend/internal/handlers/friends.go`: account-scoped friendship and invitation operations.
- `frontend/src/modes/party`: classic party and new arcade-specific game interfaces, lazy loaded.
- `frontend/public/data`: pinned map geometry and licence/source notes.

## Development
Run the backend with a local PostgreSQL database; Redis is optional. Use the example env files, never commit real secrets. The default backend port is 8085; Vite dev starts on 5173.

```sh
cd backend
go test ./...
go test -race ./internal/ws ./internal/game ./internal/party ./internal/handlers ./internal/middleware
go run ./cmd/server
```

```sh
cd frontend
npm ci
npx tsc --noEmit -p tsconfig.app.json
npm test -- --runInBand
npm run build
npm run dev
```

## Deployment and security
- Set database and JWT settings in Render's environment, never in Git. `backend/render.yaml` now contains secret placeholders. Rotate any previously exposed credentials; a clean current file does not remove historical copies.
- Production browser origins are exact HTTPS origins, including `https://bri-world.vercel.app` and the existing Render app. Additional exact trusted origins can be configured via `ALLOWED_ORIGINS`; wildcards are ignored.
- Set `FRONTEND_URL` to the trusted production website for password recovery. Set `BREVO_API_KEY` and `MAIL_FROM` (a verified Brevo sender) in Render. Recovery and welcome mail use Brevo’s HTTPS transactional API; SMTP is not used. Render Free blocks standard SMTP ports. See [Brevo transactional email setup](https://developers.brevo.com/docs/send-a-transactional-email). Tests use mock transport only.
- Authentication checks active accounts, validates guest JWTs separately and validates actions against room membership and round IDs. Custom uploads restrict type and size. New party choices/briefs are private until the appropriate reveal.
- A single free Render instance is the current architecture. Existing modes and eligible arcade games default to six active players; Tumblewood is capped at four. Eight-player arcade rooms require the explicit server feature gate and staged load testing; no production stress testing. Room state is in memory; a service restart terminates active matches.
- Friends schema migration is additive and doesn't reset accounts, ranks or game history.
- Protected account routes verify the stored current session ID. Password reset revokes old sessions and active account socket connections.

## Verification
Go tests cover the classic dataset, party and arcade lifecycles, deterministic solvability and private state, room identity/authorization, duplicate scoring, race conditions, local two- and eight-player WebSocket synchronization, and friendship requests/invitations. React tests verify mode interaction, profile/room components and friends flows. Browser tests should cover real mobile widths, landscape, short desktop windows and keyboard-sized viewports. The intended design is lightweight and friendly rather than relying on visual effects to create fun.


## Arcade art, controls and review workflow
- Original SVG/Canvas illustrations, image-generated environment art and Blender/custom procedural 3D characters are used in the new collection. The listing thumbnails are compressed independently of gameplay art; large assets and Three.js load only when their mode opens. Art exported to 1920×1080 may be resampled from a smaller generation source; vector and 3D visuals render at device resolution.
- Settings → Game controls, or the gamepad button during an arcade match, provides WASD (arrow-key alternatives), local keyboard rebinding, left/right touch layout, size, spacing, opacity, fullscreen orientation, reduced motion and gamepad enablement for games that support gamepads. The fullscreen button requests browser fullscreen after a deliberate tap, defaults to landscape on compatible touchscreen browsers, and supports portrait or auto. Unsupported browsers stay usable in focus mode with manual device rotation. Active multiplayer clocks continue while settings are open; bindings never affect authoritative scoring.
- For automated real-browser playthroughs see `frontend/scripts/qa-arcade.py` and per-game drivers. `frontend/scripts/run-local-arcade-qa.sh` builds and runs the actual Go backend, a disposable local PostgreSQL cluster and static Vite preview; it requires local Go/npm, PostgreSQL binaries, Python Playwright/Pillow (and websockets for display QA) and a Chromium executable. Set `QA_PGBIN`, `QA_CHROMIUM` and `QA_OUT` as needed. Do not set production credentials. To test the fullscreen shell and all nine orientations, set `QA_DISPLAY_ONLY=1`. Example: `scripts/run-local-arcade-qa.sh ROOM_SERVICE TUMBLEWOOD`.
- The isolated preview is not a production deployment; use real screenshots and playtest findings to approve each selected mode before a merge.
