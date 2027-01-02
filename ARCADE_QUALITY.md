# Arcade quality verification

This is a release-review record for the nine arcade games, not a claim that every possible device or network has been certified. The tests run against disposable local services and guests; no production account data or load testing is used.

## Gameplay changes

| Game | Review focus |
|---|---|
| Sketch Relay | Local-clue fidelity, transparent scoring on transformed chains, drawing controls, invalid input, lock/reload and reveal pacing. |
| Snapshot Switch | Explicit two-pick commitment, partial and wrong outcomes, stronger distinguishing silhouettes, reusable scene art, keyboard confirmation. |
| Room Service | Ingredient and order coverage, intentional short trays, waste scoring, non-participation, compact landscape controls. |
| Court of Nonsense | Fair opponent rotation, anonymous eligible jury votes, lock/reload, custom argument safety. |
| Midnight Museum | Two plausible suspects in forged-register cases, evidence verification, no predictable sole-name giveaway. |
| Ghostlight Hotel | Secure delivery actions with counterplay against pranks, private resolution receipts, no idle-point farming. |
| Critter Couture | Two-player Double Act challenge, genuine scoring and budget strategy, 96 challenge combinations, accessible 2D preview. |
| Tumblewood | Concurrent placement receipts, collision and ownership checks, exact visitor feedback, contribution summary, 3D model reuse. |
| Cloudhop Crew | Deterministic packed input, interruption/reload recovery, responsive touch, cached animation art, mobile-friendly canvas budget. |

## Shared invariants

- One authoritative room epoch per phase, including the final `done` result. Stale callbacks never acquire a newer round's identity.
- Viewer-specific frames are not freely broadcast. Reconnect restores committed selections but never gives a player another player's hidden data.
- Temporary host disconnect is not a permanent departure. Explicit leave transfers ownership immediately; a replaced socket stops retrying.
- The browser obtains a one-use, room-bound connection ticket. A pending ticket cannot be reused, and application/session tokens are not included in new-client upgrade URLs.
- Redis mirrors are ordered and bounded; Redis failure does not block the authoritative room event loop. This does not imply cross-process recovery or horizontal scaling.
- Chat/reaction bursts and UTF-8 byte length are bounded server-side; chat drafts and read position are retained across layout changes.

## Verification methods

- Go unit tests and race detector (`go test -race ./internal/ws ./internal/party`).
- TypeScript type checking and Jest UI/engine contracts.
- Complete seeded game-engine matches with mixed scores, invalid input, ties, timeouts, reconnect, and varied player counts.
- Real local browser sessions with real Go WebSockets and disposable PostgreSQL; desktop, mobile portrait, fullscreen, rotation, narrow landscape, and intentional renderer/context fallback checks.
- The opt-in 20-room / 160-socket local stress fixture processed 480 actions and 4,160 personalized updates with no missing/stale states. Local process figures include the test clients, DB and Redis are omitted, and production Render capacity remains unproven. Keep the eight-player feature flag off pending deployment-specific validation.

The Cloudhop Android-style performance profile uses Chromium with software rendering, 390×844 CSS pixels, DPR 3 and 4× CPU throttling. It is a proxy for resource-constrained mobile behavior, not a measurement of an actual Motorola phone. Tune and verify on real hardware before claiming a universal frame rate.

On one identical seeded course under that profile, cached artwork improved measured RAF throughput from 32.6 to 43.3 FPS, and p95 frame interval from 50.1 to 33.4 ms. Per-frame vector-path allocations dropped from 11,404 to zero over the sampled run. Genuine touch-down to pressed-feedback timing was 4.9 to 0.9 ms. Physical reversal remained approximately 132 ms in that stress run; the visual character now faces a newly held direction immediately without changing the authoritative physics. These are local comparative measurements, not device guarantees.
