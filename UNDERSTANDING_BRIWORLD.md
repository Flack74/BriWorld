# Understanding BriWorld

**Architecture guide — January 2027**

BriWorld is a browser geography, party and animated arcade game. It is a **server-authoritative multiplayer system**, not a collection of disconnected mini-apps. This guide describes the current runtime after the party-game expansion, the friends/profile redesign, security hardening and the responsive frontend work. Start here when onboarding, investigating a bug or planning a feature.

For a quick start, see [README.md](README.md). The code and tests linked below take precedence over this guide if they diverge.

## 1. Mental model

- The browser renders an individual player's view and submits **intent**: choose an answer, paint a country, vote, claim tiles, chat, or start a room.
- The Go server authenticates the sender, checks room membership and the current round/phase, validates the intent, applies it once, advances the authoritative state, and emits a public or viewer-specific snapshot.
- PostgreSQL stores durable account and match-related data. Redis is an optional runtime adjunct, **not** the authority for room membership, game rules or scores.
- Every room is currently owned by one running Go process. Horizontal scaling is not implemented just because Redis exists.

```mermaid
flowchart LR
    U[Player browser] -->|HTTPS static assets| V[Vercel: React / Vite]
    U -->|HTTPS API / WSS| E[Render TLS edge]
    E -->|HTTP / WebSocket upgrade| S[Go Fiber service]
    S --> P[(PostgreSQL: durable records)]
    S -. optional runtime metadata .-> R[(Redis)]
    S --> C[Cloudinary media]
    S --> B[Brevo HTTPS email API]
    S --> G[Classic and party game engines]
    G --> S
```

The frontend is public, and the API is publicly reachable; security comes from server-side checks, not from hiding endpoint URLs.

## 2. Deployment topology and trust boundaries

| Component | Current architecture |
|---|---|
| Web client | [bri-world.vercel.app](https://bri-world.vercel.app/), Vite SPA, immutable hashed assets |
| API and live socket | [briworld.onrender.com](https://briworld.onrender.com), Go/Fiber in a Linux Docker container |
| HTTP API | `/api/v2` |
| WebSocket | `/ws` on the backend; WSS in production |
| Database | PostgreSQL (Neon); GORM for current account/business operations |
| Optional runtime cache | Redis (Upstash-compatible), TLS enabled in production configuration |
| Images | Cloudinary when configured; local upload fallback where supported |
| Transactional email | Brevo HTTPS API; SMTP is not required |

As checked in January 2027, the existing Render workspace service uses the free plan, one instance in Oregon, and **manual deployments from main**. Vercel builds frontend changes from Git. These are separate hosting boundaries. Frontend-only changes do not require a Render restart.

Render owns the publicly reachable HTTPS endpoint. The application binds its configured port on all container interfaces (production normally 8080). Render's edge terminates TLS and forwards HTTP/WebSocket traffic. Port 8080 is not independently exposed to the public Internet by this binding. The database and Redis have their own access controls.

The repository's root [Dockerfile](Dockerfile) provides a multi-stage build, copies the compiled Go server, static data, frontend build and music assets into a runtime image, and runs as a non-root user. The existing [backend/render.yaml](backend/render.yaml) is a configuration template, not a reliable description of the already-provisioned service: its service name, plan and build path may differ from the dashboard. Do not apply it blindly or create a second service. Confirm the current dashboard build path against the root Dockerfile before changing deployment configuration.

The [Vercel configuration](frontend/vercel.json) serves SPA routes via index.html and caches hashed assets. Application secrets must **never** be embedded in those assets.

## 3. Active game modes

The two registries are [frontend/src/constants/gameModes.ts](frontend/src/constants/gameModes.ts) and [backend/internal/ws/party_room.go](backend/internal/ws/party_room.go) (`IsSupportedMode`). Keep them synchronized.

| Mode | Wire identifier | Solo | Private/public | Core loop |
|---|---|:---:|:---:|---|
| Flag Quiz | FLAG | Yes | Yes | Identify the flag by typing or choosing one answer. |
| World Map | WORLD_MAP | Yes | Yes | Name/claim countries; solo exploration or competitive territory race. |
| Silhouette | SILHOUETTE | Yes | Yes | Identify the country outline; typed or multiple choice. |
| Border Logic | BORDER_LOGIC | Yes | Yes | Deduce the country using its neighbors. |
| Atlas Dispatch | ATLAS_DISPATCH | Yes | Yes | Evaluate route information and coordinate/vote on a mission. |
| Signal Garden | SIGNAL_GARDEN | Yes | Yes | Claim connected matching tiles, with collision rules and solo bonuses. |
| Passport Market | PASSPORT_MARKET | Yes | Yes | Draft or reserve country cards for a private contract and limited budget. |
| The Casebook | CASEBOOK | Yes | Yes | Spend evidence tokens and solve a uniquely answerable deduction puzzle. |
| Split Decision | SPLIT_DECISION | No | Yes | Vote privately and predict the distribution of choices, then reveal. |
| Atlas Daily Circuit | DAILY_CIRCUIT | Yes | No | Three geography puzzles seeded by the UTC day; share a scorecard. |

| Sketch Relay | SKETCH_RELAY | No | Yes | Draw/caption successive secret relay cards, vote anonymously and reveal. |
| Room Service | ROOM_SERVICE | No | Yes | Call ingredient requests, send portions, plate and resolve service waves. |
| Snapshot Switch | SNAPSHOT_SWITCH | No | Yes | Observe authored scene, remember visual prop changes, lock two objects. |
| Court of Nonsense | COURT_OF_NONSENSE | No | Yes | Fictional advocates present evidence/arguments; rotating jurors vote. |
| Midnight Museum | MIDNIGHT_MUSEUM | No | Yes | Unknown thief, private witness alibis, inspection and object accusation. |
| Ghostlight Hotel | GHOSTLIGHT_HOTEL | No | Yes | Hidden prankster, service grid, simultaneous prop actions and vote. |
| Critter Couture | CRITTER_COUTURE | Yes | Yes | Budget-constrained modular 3D wardrobe and anonymous runway votes. |
| Tumblewood | TUMBLEWOOD | Yes | Yes | Cooperative/solo seeded 3D park placement, reachability and visitor goals. |
| Cloudhop Crew | CLOUDHOP_CREW | Yes | Yes | Deterministic platform courses, checkpoints, client physics replayed by Go. |


Capacity is authoritative in [mode_capacity.go](backend/internal/ws/mode_capacity.go): classic and eligible arcade modes default to six active players; Tumblewood is capped at four. Court requires three, Midnight Museum and Ghostlight Hotel four, other multiplayer games two. Lobby snapshots include min/max. The eight-player feature flag is off by default; 12 physical sockets and 24 reserved memberships remain separate constraints. Solo and the newer party modes are casual during playtesting; classic multiplayer can update competitive ratings. Capital Rush, Last Standing, Emoji Quiz, Team Battle, and Audio/Anthem are retired, not selectable modes. Chat emoji are a separate social feature. Existing historical account records are not erased.

## 4. Backend architecture

Go 1.25, Fiber v2, Fiber WebSocket, GORM/PostgreSQL, go-redis, JWT v5, Cloudinary Go SDK. See [go.mod](backend/go.mod) for exact dependency versions.

| Boundary | Primary entry points | Responsibility |
|---|---|---|
| Entrypoint | [cmd/server/main.go](backend/cmd/server/main.go) | Load environment, bootstrap, handle shutdown. |
| Composition root | [bootstrap/app.go](backend/internal/bootstrap/app.go) | DB, migrations, optional Redis, mailer, static data, CORS, routes, workers. |
| Configuration | [config/config.go](backend/internal/config/config.go), [origins.go](backend/internal/config/origins.go) | Environment parsing, connection config, exact allowed origins. |
| Persistence | [database](backend/internal/database), [models](backend/internal/models) | Schema, constraints, data access, account identity and profile assets. |
| Transport | [http/routes.go](backend/internal/http/routes.go), [middleware/auth.go](backend/internal/middleware/auth.go), [handlers](backend/internal/handlers) | HTTP validation, auth, responses, uploads, friends. |
| Business services | [services](backend/internal/services) | Auth, ranking, seasons, metadata, sessions. |
| Geography | [game](backend/internal/game) | Country lookup, indexes, question generation, classic mode metadata. |
| Party engines | [party](backend/internal/party) | Seeded per-mode rules, state, action validation and viewer-specific views. |
| Realtime | [ws](backend/internal/ws) | Admission, identity, hub, rooms, timing, state transitions, chat, reconnect. |
| Runtime support | [redis](backend/internal/redis), [keepalive](backend/internal/keepalive), [mailer](backend/internal/mailer) | Cache adjunct, housekeeping, HTTPS mail. |

### Startup and failure boundaries

The entrypoint loads local environment where appropriate; bootstrap creates the DB connection, checks/migrates schema, performs additive profile/friends migration, attempts Redis, initializes mail, loads static datasets, wires Fiber routes, and starts room cleanup/workers. Database or game-data initialization failure prevents startup; optional Redis or mail failure is reported without preventing ordinary gameplay. Production rejects a missing, weak or known development signing secret.

### Persistence

PostgreSQL is authoritative for users, account identity, password hashes and session state, profile assets and customization, friendship relationships and invitations, room/game history, rank and metadata (seasons, mastery, achievements, daily challenges). Some legacy SQL/query or metadata paths remain; a table being defined is not proof a feature is actively used.

The migrations and GORM models live in [database](backend/internal/database) and [models](backend/internal/models). Changes must preserve existing accounts, historical outcomes and constraints. Registration/rename case-insensitivity is enforced in the account identity layer, not just in the form.

Redis tracks selected live runtime data such as player presence, paint ownership and timer metadata when available. A bounded per-room mirror worker preserves operation order and gives each cache request a two-second context deadline; room authority, scoring, and timer delivery do not wait for Redis. Mirror backlogs are logged and temporary keys expire; dropped cache updates do not revoke committed game actions. The room snapshot manager is **process memory** with a 30-minute retention window; it is not a durable cross-process backup. A backend restart or instance migration can terminate active games. Do not promise cross-instance reconnect or add replicas before externalizing ownership and recovery.

## 5. Real-time gameplay and protocol

### Admission and connection

1. Select a supported mode and room type. A new multiplayer room is reserved by `POST /api/v2/rooms`. Reservations expire after two minutes.
2. Registered players use a signed account session; guests request a signed, name-bound guest token via `POST /api/v2/ws/guest-session`. A guest token is distinct from an account credential and cannot stand in for a registered user.
3. Connect to `/ws` with room/mode/type, session, rounds, timeout and the appropriate credential. The server verifies origin, token/identity, supported mode, reservation or existing room, and capacity. A join is not authorized by the username or room code alone.
4. [hub.go](backend/internal/ws/hub.go) admits/locates a room; [room_client.go](backend/internal/ws/room_client.go) maintains connected members, ownership, spectators and replacement/reconnect behavior.
5. Start only as the room owner with the minimum active roster. The server freezes the roster and starts the correct classic or party engine.

```mermaid
sequenceDiagram
    participant A as Player A
    participant B as Player B
    participant H as Hub / Room
    participant G as Engine
    A->>H: reserve + authenticated WebSocket join
    B->>H: validated join
    H-->>A: room_joined / room_update
    H-->>B: room_joined / room_update
    A->>H: start_game
    H->>G: start round / phase
    H-->>A: sanitized round_started or private party view
    H-->>B: sanitized round_started or private party view
    A->>H: submit_answer / party_action + round_id
    H->>G: validate and apply
    H-->>A: feedback and snapshot
    H-->>B: public snapshot or viewer-specific view
    H->>G: deadline or all players decided
    H-->>A: reveal / next phase / game_completed
    H-->>B: reveal / next phase / game_completed
```

### State and concurrency

- [rooms.go](backend/internal/ws/rooms.go) owns the room mutex, participant maps, engine and state. [room_game.go](backend/internal/ws/room_game.go) handles start, timer, round transitions, end and rematch.
- [room_answer.go](backend/internal/ws/room_answer.go) locks the **first valid submission**, whether right or wrong. Correctness is stored separately from attempted answers. Duplicate clicks, retries, stale round IDs, spectators and late messages must not score.
- Quiz feedback uses bounded server-time scoring (70 correct points plus up to 30 speed points); the client cannot decide points or response time.
- Classic question broadcasts strip correct country name/code and flag code. Flag images use an opaque round URL; multiple-choice options are shuffled and supported for all Flag/Silhouette room types. Optional practice hints are solo-only. Do not infer that a public image cannot be visually recognized; the protocol must not send an explicit answer before the appropriate reveal.
- Party engines implement a common [Engine interface](backend/internal/party/engine.go), with deterministic seed-based generation and per-viewer snapshots. The live room selects a cryptographically random seed except for the intentionally UTC-seeded Atlas Daily Circuit. Private contracts, evidence, votes and predictions must never be included in room-wide messages.
- [room_broadcast.go](backend/internal/ws/room_broadcast.go) creates versioned snapshots; immutable copies are taken under synchronization. The frontend ignores stale versions/epochs rather than applying older state over newer state.
- [connection.go](backend/internal/ws/connection.go) and [client.go](backend/internal/ws/client.go) handle socket I/O, queues and bounds. Backpressure must not silently corrupt reliable state.
- Disconnect grace is 90 seconds; [reconnection.go](backend/internal/ws/reconnection.go) and [room_state.go](backend/internal/ws/room_state.go) handle in-process recovery. Explicit leave/close is distinct from transient disconnection. Owner transfer and rematch preserve the appropriate score history and reset per-round state.

### HTTP and WebSocket contracts

Use [routes.go](backend/internal/http/routes.go), [friends.go](backend/internal/handlers/friends.go) and [room_messages.go](backend/internal/ws/room_messages.go) as the exact contracts.

| HTTP group (under /api/v2) | Scope |
|---|---|
| GET /health | Public status, not a deep dependency health check. |
| GET/POST /rooms | Public discovery / bounded room reservation. |
| POST /auth/register, /login, /refresh, /forgot-password, /reset-password | Auth and recovery; route group rate-limited. |
| GET/PUT /user/profile; PUT /user/profile/customization | Account-scoped identity and preferences. |
| POST/DELETE /user/avatar, /banner, /avatar-decoration | Authenticated media mutation; upload rate/type/size constraints. |
| GET/POST /user/profile-assets; DELETE /user/profile-assets/:assetId | Account asset library. |
| GET /friends, /friends/lookup; POST /friends/request, /friends/:peerId/{action} | Account-scoped social relationship transitions. |
| POST /friends/invites; POST /friends/invites/:inviteId/accept or /decline | Private game invitations. |
| GET /leaderboard, /season, /daily-challenge; rank/mastery/achievements and daily completion routes | Rankings and metadata; account-only operations require auth. |
| POST /ws/guest-session; GET /ws/flag/:room/:round | Guest identity and round-specific flag asset. |

The WebSocket envelope is JSON: `{"type":"submit_answer","payload":{"round_id":1,"answer":"Example"}}`. Other intents include `start_game`, `party_action`, `paint_country`, `chat_message`, room/color controls, and leave/restart. Outputs include `room_joined`, `room_update`, `round_started`, `state_snapshot`, `answer_submitted`, score/reveal/game-completion events and viewer-specific party messages.

Validate at the server boundary even when the UI disables a control. A browser is never a trusted game authority.

## 6. Frontend architecture

React 18 + TypeScript + Vite, Tailwind CSS and Radix/shadcn components; React Router, TanStack Query, D3/topojson for map views.

- [App.tsx](frontend/src/App.tsx) sets up QueryClient, theme, router, toasts and lazy routes.
- [Home.tsx](frontend/src/pages/Home.tsx) / [home-editorial.css](frontend/src/pages/home-editorial.css): editorial game discovery, search/filter, actual mode artwork, daily feature. [BriWorldNav.tsx](frontend/src/components/BriWorldNav.tsx) provides shared responsive navigation and the current account's photo.
- [Lobby.tsx](frontend/src/pages/Lobby.tsx), [GameLobby.tsx](frontend/src/components/lobby/GameLobby.tsx), [WaitingRoom.tsx](frontend/src/pages/WaitingRoom.tsx): mode/room options, reservations, joining, invitation and lobby lifecycle.
- [Game.tsx](frontend/src/pages/Game.tsx), [ModeRenderer.tsx](frontend/src/modes/ModeRenderer.tsx), [modes/party](frontend/src/modes/party): common arena, classic prompts, fifteen mode-specific party and arcade views.
- [useWebSocket.ts](frontend/src/hooks/useWebSocket.ts): socket lifecycle, state/snapshot processing, outgoing intents. [useSession.ts](frontend/src/hooks/useSession.ts), [useGameState.ts](frontend/src/hooks/useGameState.ts), [useRoomManagement.ts](frontend/src/hooks/useRoomManagement.ts), [usePlayers.ts](frontend/src/hooks/usePlayers.ts), [useChat.ts](frontend/src/hooks/useChat.ts): distinct lifecycle and display concerns.
- [useBriViewport.ts](frontend/src/hooks/useBriViewport.ts): responsive visible viewport, including reduced height when a mobile keyboard opens.
- [index.css](frontend/src/index.css) and [atlas-finish.css](frontend/src/atlas-finish.css): shared tokens, responsive shells, mobile chat, game layouts, light and dark styling. Home, lobby, profile, friends and leaderboard use fluid normal-zoom desktop widths; preserve mobile compactness and keyboard accessibility.
- [apiBase.ts](frontend/src/lib/apiBase.ts), [api.ts](frontend/src/lib/api.ts), [friendsApi.ts](frontend/src/lib/friendsApi.ts): API endpoints, authorization/response handling. [accountIdentity.ts](frontend/src/lib/accountIdentity.ts) projects the existing profile into a short-lived session-scoped navigation cache. Initials are only a missing/failed-image fallback.

The UI must not create an alternate score, time, identity or room state. Add tests at the hook/renderer boundary and the server transition that actually owns the feature.

## 7. Accounts, profile, social features and email

### Account and session security

Registration/login use bcrypt-backed passwords and JWTs. Protected HTTP routes check active account identity and the stored session ID; login/session changes and password recovery invalidate prior sessions. Guest tokens have separate signing context and name binding. Modern clients obtain a short-lived, single-use opaque connection ticket through `POST /api/v2/ws/ticket` and pass that ticket, not their reusable JWT, in the upgrade URL. Tickets are bound to the verified principal, room, mode, session and join/watch scope; the backend stores only ticket hashes with a 30-second lifetime and bounded pending capacity. Legacy authentication is retained for rolling deployment compatibility. WebSocket operations also validate the session principal, membership and round/phase identity. Never accept a username supplied by the browser as proof of ownership.

Recovery uses a random single-use reset token; only its digest is stored, with a one-hour expiry and a cooldown. Unknown accounts return a generic response when mail is configured. An unconfigured mailer reports recovery unavailable. A successful reset changes the password and revokes old session credentials. The trusted frontend URL receives the reset link; no tokens or recipient addresses belong in logs.

[mailer.go](backend/internal/mailer/mailer.go) uses Brevo's HTTPS transactional API with bounded timeouts and no redirects. SMTP port 587 is not required and is blocked on Render Free. The mailer must have a valid API key and verified sender. A startup message confirming configuration is not proof that the recipient received the email.

### Profile and media

The profile covers public player identity, avatar/banner, cosmetics, match record, rank, and private account details. [Profile.tsx](frontend/src/pages/Profile.tsx) owns editing; [ProfileAvatar.tsx](frontend/src/components/ProfileAvatar.tsx), [ProfileDecorationOverlay.tsx](frontend/src/components/ProfileDecorationOverlay.tsx), and image editor dialogs compose/crop the assets. Original preset frames and optional supported animated media are separate visual layers. Navigation uses the existing avatar URL rather than inventing another profile system.

The Go [avatar handler](backend/internal/handlers/avatar_handler.go) validates allowed formats and sizes and checks asset ownership; supported avatar/banner images include JPEG/PNG/WebP/GIF. Cloudinary is the durable media provider when configured. Do not rely on local container uploads surviving a Render restart. Keep emails, secrets and private fields out of public profile responses.

### Friends and private invitations

[Friends.tsx](frontend/src/pages/Friends.tsx) and [friends.go](backend/internal/handlers/friends.go) implement exact-name search, send/accept/decline/cancel, remove, block/unblock and invitation acceptance. Relationship transitions are transactional and account-scoped by immutable IDs. Invitations expire after ten minutes, require accepted friends and a valid private room, and the recipient gets the room code upon acceptance. There is no voice chat. Game chat is text plus emoji/reactions, themed and constrained to the visible chat rail.

## 8. Configuration and credential handling

**Production secrets belong only in Render's server-side environment.** Vercel can hold deployment configuration, but all `VITE_*` values are public after bundling. Never place database credentials, signing secrets, Brevo/Cloudinary private keys or other service credentials in Vercel's browser-facing environment.

Do not commit real `.env` files, API tokens, private keys, connection strings with user/password, session cookies, reset links or provider credential screenshots. The [backend example](backend/.env.example) and [frontend example](frontend/.env.example) contain placeholders and public development settings only.

| Environment setting | Where / meaning |
|---|---|
| DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME, DB_SSL_MODE | Render; PostgreSQL connection. Require TLS in production. |
| JWT_SECRET | Render; strong random signing secret, never a public/default value. |
| JWT_EXPIRY, REFRESH_TOKEN_EXPIRY | Render; session expiry durations. |
| REDIS_ADDR or REDIS_HOST/REDIS_PORT, REDIS_PASSWORD, REDIS_DB, REDIS_TLS | Render; optional runtime Redis. |
| CLOUDINARY_API_ENVIRONMENT_VARIABLE **or** CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET | Render; media service. Use the correctly spelled name for future configuration. |
| BREVO_API_KEY, MAIL_FROM | Render; HTTPS API key and verified sender. SMTP variables are legacy and unused by this mailer. |
| FRONTEND_URL, ALLOWED_ORIGINS | Render; trusted production site and exact allowed origins. |
| PORT, ENV, MAX_PLAYERS_PER_ROOM, ROUND_DURATION_SECONDS, ROUNDS_PER_GAME | Render; runtime configuration. |
| ARCADE_EIGHT_PLAYER_ROOMS | Optional boolean, false by default. Enable eligible new modes up to eight players only in an explicitly monitored pilot. |
| VITE_API_URL, VITE_WS_URL | Vercel; **public** API/WSS endpoints. No credentials. |

Local development secrets may be supplied through untracked local environment or a shell secret store. Never reuse production secrets in local fixtures. Environment examples must remain safe to read publicly.

For incidents: revoke/rotate a credential at its provider; update the corresponding Render environment, coordinate the deployment, and confirm healthy startup; only then invalidate obsolete credentials. Removing a value from current source does **not** remove it from Git history, caches or forks. A previously exposed database credential still needs rotation if it has not already been rotated. Do not rewrite public history without explicit owner coordination.

## 9. Local development and verification

Use Go 1.25, Node 20+ and a **development** PostgreSQL instance. Redis is optional. Create an ignored `backend/.env` from the placeholder example and fill in local values only. Vite's proxy targets localhost:8085 so set PORT=8085 for the backend. The server loads local environment; the production runtime receives environment variables from Render.

```sh
cd backend
go mod download
go test ./...
go test -race ./internal/ws ./internal/game ./internal/party ./internal/handlers ./internal/middleware
go run ./cmd/server
```

In a separate shell:

```sh
cd frontend
npm ci
npx tsc --noEmit -p tsconfig.app.json
npm test -- --runInBand
npm run build
npm run dev
```

Open http://localhost:5173. To verify a running backend, use `GET /api/v2/health` and then actual API/socket flows. PostgreSQL-backed integration tests require a dedicated test DB via BRIWORLD_TEST_POSTGRES; do not aim them at production. Use mock email/media transports; never send real mail as a routine automated test. The example config is not a production credential source.

### Release checklist

1. Inspect the diff for actual secrets, provider connection strings, token-containing logs and accidental environment files; run a redacted secret scanner.
2. Run Go tests/race tests for realtime changes; TypeScript, Jest and build for frontend changes.
3. Play a real solo round and two-browser public/private rounds, including incorrect first guesses, duplicate/stale submissions, reconnect, rematch, owner leave, private party state and result counts.
4. Check desktop at normal and 125% zoom, narrow and landscape phones, tablet, short laptops, ultrawide, both themes, keyboard-visible inputs, touch targets, focus and screen-reader labels. Inspect actual rendered screenshots, not just absence of horizontal overflow.
5. Promote only the exact tested revision. On backend deploys check active-room interruption, Render logs, health and room admission. On frontend deploys check the Vercel production URL and built asset revision. A documentation-only change does not require manual backend redeploy.
6. Verify email separately with a controlled account; a successful HTTP response alone does not prove delivery.
7. Record failures honestly. Do not stress-test the shared production instance or claim a player capacity beyond verified limits.

## 10. Where to investigate first

| Symptom | Start here |
|---|---|
| Wrong counts, double scoring, stale rounds | `room_answer.go`, `room_game.go`, `room_broadcast.go`, frontend `useGameState` / `useWebSocket` |
| Correct answer revealed early | Classic public question serializer, opaque flag asset, party engine viewer snapshots |
| Room won't join or start | `handlers.go`, `identity.go`, `hub.go`, `room_client.go` |
| Reconnect, host transfer, rematch | `reconnection.go`, `room_state.go`, room membership/cleanup |
| Party mechanic incorrect | Matching file in `internal/party`, `party_room.go`, matching React mode |
| User profile/avatar not refreshing | `profile_handler.go`, `avatar_handler.go`, `Profile.tsx`, `accountIdentity.ts`, `BriWorldNav.tsx` |
| Friend request/invite bug | `friends.go`, `friendsApi.ts`, `Friends.tsx`, waiting-room invitation flow |
| Login or password reset | `auth_handler_gorm.go`, auth service, middleware, `password_reset_handler.go`, `mailer.go` |
| Mobile keyboard, chat, desktop alignment | `useBriViewport.ts`, `GameChat.tsx`, `index.css`, `atlas-finish.css`, relevant page styles |
| Build or deployment | Root Dockerfile, Vercel config, Render dashboard settings and logs |

**Engineering rule:** keep server state authoritative, secrets out of Git/browser bundles, game rules testable, UI responsive, and changes small enough to verify. Preserve useful existing features; do not duplicate them. Fun and fairness come before ornamental complexity.


## Animated arcade engine and art pipeline

The nine arcade engines extend the same server-authoritative `party.Engine` contract. Multiple subphases use the `playing` state with mode-local stages; the room increments the epoch at every transition, validates the rendered epoch on actions, and serializes per-viewer data. Client-only visual state (character poses, particle motion, local drawing preview) is never a scoring input without validation. The client renders a private frame only alongside its matching public epoch; completion preserves the final done epoch, while rematches advance it. A replaced socket receives an explicit close code, and ordinary host reconnects have a brief ownership grace rather than silently handing the room to another player.

- Sketch Relay transmits bounded compact palette drawings once per locked step; it does not stream bitmap frames or use arbitrary SVG uploads. Captions are treated as text.
- Visual observation scenes are authored vector variants. Memory tasks are casual because a client can retain an observation it has legitimately seen.
- Social deduction rooms project private evidence and roles per participant, with spectator-safe data and anonymous intermediate logs.
- Room Service uses server-owned ingredient portions; Court and Critter votes are server-checked and cannot be self-votes. Tumblewood validates tile ownership, budget, paths and wishes; Cloudhop parses bounded input logs, validates elapsed time before simulating and computes points from replay.
- [useArcadeControls.ts](frontend/src/hooks/useArcadeControls.ts) stores local control bindings and touch options; [ArcadeControlPanel.tsx](frontend/src/components/ArcadeControlPanel.tsx) is reused in Settings and the in-match dialog. Gamepad handling is mode-specific. Native keyboard focus and mouse/touch work independently of the remapping. Reduced motion leaves essential gameplay cues intact.
- A per-player room token bucket bounds expensive arcade actions including rejected attempts; the transport retains existing WebSocket message and frame bounds. The physical 12-socket cap cannot be bypassed by old memberships, and a frozen roster player can reclaim a seat occupied by a spectator.
- Three.js and GLTFLoader are lazy-loaded by the individual mode. Original Blender source and compact GLBs are checked into mode assets; environment illustrations are served as static WebP with separate compressed discovery thumbnails. No server renders animation frames or shares private scene state through Redis. Do not embed assets or database secrets in network snapshots.
- Run local UI QA through `frontend/scripts/run-local-arcade-qa.sh` against a disposable PostgreSQL cluster and production-style Vite build. Screenshots and GIFs are captured from actual player interactions. For real free-tier deployment, measure CPU quota, p95 latency, outbound bandwidth and memory; keep eight-player gate off pending approval.

### GPU and future service separation
WebGL renders on the player's browser/device. A WebGL renderer's `powerPreference` is an OS/browser-dependent hint, not permission to force a GPU. The current 3D scenes prefer low power, adapt render cadence/resolution and supply a flat or SVG alternative when 3D is unavailable. Canvas, SVG and physics also run locally where practical. WebGPU can be evaluated later as an optional capability with WebGL fallback; do not assume support from browser name alone.

Keep the current single Go backend for these lightweight authoritative engines until profiling demonstrates a need. If a mode needs dedicated real-time simulation or independent scaling, move that engine behind a separate game service, not a separate user experience: BriWorld retains identity, friends, discovery and its frontend; create server-signed, short-lived room admission tickets and route by mode to its assigned service. Keep each room on one authoritative service, separate internal credentials and rate limits, and coordinate invites, results and room ownership through authenticated service APIs. Do not share JWT signing keys unnecessarily or trust a client-selected service URL. No infrastructure split or new paid service is required for this preview.

### Display and replay variety (arcade)
- WASD is the default movement mapping with arrow-key alternatives. Saved custom controls are retained. Players choose fullscreen landscape, fullscreen portrait or auto rotation in Game controls.
- Fullscreen requires an explicit user gesture; the document root is the fullscreen element so controls, leave dialogs and portaled chat remain accessible. Orientation locking is optional and feature-detected. Unsupported browsers use in-app focus mode and a manual-rotation notice; no forced CSS rotation.
- Actual visual viewport sizing and safe-area padding update on resize, orientation and fullscreen changes. Short landscape multiplayer uses a compact side utility dock so the arena retains vertical room. Discrete taps preserve browser scrolling; continuous movement and drawing use pointer capture locally.
- Replay content is composed from authored data and deterministic server-side generators, without a third-party generation service. Each match avoids duplicate scenarios where possible, and tests verify hidden-state privacy, solvability and variation across seeds.

The post-launch replay expansion includes 3,793 Sketch Relay prompt combinations; eight Snapshot Switch environments with 56 objects and 168 shape/count variants; 64 recipes, 32 guests and 16 Room Service themes; 60 Court cases with original evidence/argument cards; 52 Museum exhibits and 12 case themes; 48 Hotel props and 12 night themes; 48 Critter briefs and 49 wardrobe items; seeded Tumblewood terrain, visitor wishes and ranger contracts; and varied Cloudhop course routes with visible coins, moving gem platforms, combo rewards and forgiving jump input. These counts describe the authored ingredients or tested composition space, not a guarantee that players will never see a repeated individual item. The gameplay tests include mixed-ability rivals, partial success, intentional errors, timeouts, ties, and repeated matches—not only ideal solver runs.

### Arcade quality and reconnect safeguards

- Sketch Relay rewards fidelity to the *received* clue at each relay leg, not only the original prompt; Snapshot Switch explicitly locks picks, supports keyboard confirmation, and distinguishes wrong and partial results.
- Room Service labels ingredient portions, guards duplicate servings, and requires actual participation. Court of Nonsense anonymizes eligible ballots and excludes self-votes.
- Museum forged-register cases retain multiple plausible suspects until evidence is verified. Hotel secure actions protect deliveries against pranks without exposing private plans.
- Critter Couture uses an explicit two-player judging challenge instead of compulsory mutual voting; Tumblewood reports individual placement receipts and ownership without compromising shared scoring.
- Cloudhop keeps a deterministic 60 Hz input replay separate from visual quality, accepts bounded packed input for long alternating controls, and restores only local, untrusted attempts across reconnects. The Go server replays the submitted input and decides the score.
- Room chat limits are enforced per verified principal across reconnects. The frontend preserves an unsent draft across panel changes and counts UTF-8 bytes consistently with the server.
