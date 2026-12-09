# Design and architecture

Minimotors is a single static Go binary that serves a browser game. The
game itself (physics, computer drivers, rendering, music, sound, input)
runs entirely in the browser; the server delivers the files, keeps the
Top 10 lists and confines itself as tightly as Linux allows.

```
 ┌──────────────────────────── browser ─────────────────────────────┐
 │  index.html + ES modules (no framework, no build step)           │
 │                                                                  │
 │  input.js ──controls──► race.js ──► physics.js (fixed 1/120 s)   │
 │  keyboard ×4            │  ▲        ai.js (racing line, pace)     │
 │  gamepads ×4            │  └─ track.js ◄── tracks.js (12 tracks)  │
 │  touch                  │ events     difficulty.js                │
 │                         ▼                                        │
 │  main.js (screens, loop, results) ──► render.js ◄── scenery.js   │
 │      │   hud.js   effects.js              sprites.js             │
 │      │                                                           │
 │  audio.js (engines, effects) ◄── music.js (a song per track)     │
 │  settings.js (localStorage)          api.js ─────────────┐       │
 └──────────────────────────────────────────────────────────┼───────┘
                                         HTTPS / HTTP (JSON) │
 ┌──────────────────────────── minimotors ──────────────────▼───────┐
 │ cmd/minimotors   start-up: config → store → listeners → harden   │
 │ internal/config  defaults < JSON file < MINIMOTORS_* env < flags │
 │ internal/server  routing, security headers, embedded assets,     │
 │                  TLS (hot reload), redirect + ACME listener,     │
 │                  JSON API, write checks, rate limiter            │
 │ internal/scores  Top N per difficulty, round tokens (HMAC),      │
 │                  plausibility checks, atomic JSON file           │
 │ internal/harden  user switch, capabilities, no_new_privs,        │
 │                  rlimits, Landlock, seccomp                      │
 │ web/             embedded client (go:embed)                      │
 └──────────────────────────────────────────────────────────────────┘
```

## Repository layout

| Path | Contents |
|------|----------|
| `cmd/minimotors/` | `main.go`: start-up order, signals, graceful shutdown |
| `internal/config/` | configuration struct, flags, environment, JSON file, validation |
| `internal/server/` | HTTP handlers, API, middleware, certificate holder |
| `internal/scores/` | high-score store and anti-cheat round tokens |
| `internal/harden/` | Linux sandbox (Landlock, seccomp, capabilities, ...) |
| `web/` | the browser client, embedded into the binary |
| `test/web/` | Node.js tests of the tracks, physics, computer drivers and races |
| `tools/` | track checks, a track contact sheet, headless AI races, the screenshot script |
| `configs/` | example configuration files |
| `deploy/` | systemd units, SELinux module, AppArmor profile, arcade entry and cover |
| `scripts/` | certificates (self-signed, Let's Encrypt), installation, arcade |
| `docs/` | this documentation |

## Server

### Start-up order

The order matters for security: everything that needs privileges or wide
file system access happens first, then the process locks itself down,
then it starts serving.

1. **Configuration.** Defaults, then the JSON file (`-config` or
   `MINIMOTORS_CONFIG`), then `MINIMOTORS_*` environment variables, then command line
   flags. Unknown JSON fields are errors, so typos do not go unnoticed.
   Relative paths in the file are resolved against the file's directory.
2. **Score store.** Opens (or creates) `scores.json` and the HMAC key
   `round.key` in the data directory.
3. **TLS.** Loads and checks the certificate, if configured.
4. **Listeners.** Opens the main socket and, optionally, the plain HTTP
   redirect socket. Ports below 1024 need `CAP_NET_BIND_SERVICE` only for
   this step.
5. **Hardening** (`internal/harden`). Applied to every thread of the Go
   runtime (`syscall.AllThreadsSyscall`), see [SECURITY.md](SECURITY.md).
6. **Serve** until SIGINT/SIGTERM, then shut down gracefully
   (`shutdownTimeout`). SIGHUP reloads the certificate.

### HTTP

* `net/http` with the Go 1.22 method-aware `ServeMux`; no third-party web
  framework. The only dependency is `golang.org/x/sys`.
* Strict timeouts (`readTimeout`, `writeTimeout`, `idleTimeout`) and a
  header size limit protect against slow-loris clients.
* **Static files** are embedded with `go:embed`. At start-up every asset is
  gzip-compressed once in memory and gets a strong ETag, so requests cost a
  map lookup. Fonts are cached for a week; everything else is `no-cache`
  and revalidated by ETag (a 304 costs one round trip), so a new version
  is picked up at once. `-static-dir` serves a
  directory from disk instead, for development.
* **Security headers** on every response: a strict Content Security Policy
  (no inline script or style, `connect-src 'self'`, `object-src 'none'`,
  `base-uri 'none'`, configurable `frame-ancestors`), `X-Content-Type-Options`,
  `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy`,
  `Permissions-Policy`, `X-Frame-Options` (unless frame ancestors are
  configured) and HSTS over HTTPS.
* **TLS**: TLS 1.2 or newer, modern AEAD cipher suites, X25519MLKEM768 (post-quantum hybrid), X25519
  and P-256 key exchange. The
  certificate lives in a `CertHolder` used by `GetCertificate`; it is
  reloaded on SIGHUP and when the files' modification time changes
  (`tls.reloadInterval`). A broken new certificate is logged and the old one
  keeps working.
* **Redirect listener** (`tls.redirectPort`): answers
  `/.well-known/acme-challenge/` from `tls.acmeWebroot` (for certbot's webroot
  mode) and redirects everything else to HTTPS (301).

### API

| Method and path | Purpose |
|-----------------|---------|
| `GET /healthz` | liveness probe, `ok` |
| `GET /api/config` | game options for the client (title, defaults, laps, cars, modes, version) |
| `GET /api/scores?difficulty=D&limit=N` | one Top list; `difficulty=all` merges all six |
| `GET /api/scores/tables` | all lists at once |
| `POST /api/round` | starts a round, returns a single-use token |
| `POST /api/scores` | submits a finished round |

Details and examples are in [USAGE.md](USAGE.md#http-api).

### High scores and cheating

A browser game cannot prove a score is honest: the player controls the
client. The server therefore aims to make casual cheating (editing a request
in the developer tools, replaying requests, scripting thousands of
submissions) pointless while keeping the format simple.

* `POST /api/round` returns a token: `base64(difficulty, level, issue time,
  random nonce) + HMAC-SHA256` with a key that never leaves the data
  directory. It is not stored server-side.
* `POST /api/scores` must present a valid, unexpired token (`maxRound`) for
  the same difficulty. Every nonce is accepted once (the store remembers
  the nonces of live tokens), so a submission cannot be replayed.
* Plausibility: the round must have lasted at least `minRound`, the score
  must be below `5000 + pointsPerSecond × duration`, and the track number,
  mode, place (0–8), number of races, drift points (never more than the
  score) and best lap must be in range. The client asks for one token per
  human player when a race or a championship starts.
* Names are normalised (spaces trimmed and collapsed) and must be 1–16
  letters, digits, spaces, `-`, `_` or `.`; anything else is rejected.
* Writes need `Content-Type: application/json`, a same-origin `Origin` /
  `Sec-Fetch-Site`, a body under 4 KiB, and they are rate limited per client
  address (token bucket; `X-Forwarded-For` is only trusted from
  `trustedProxies`).
* The store keeps the top `perTable` entries per difficulty and writes
  `scores.json` atomically (temporary file, fsync, rename), so a crash never
  leaves a half-written file.

## Client

The client is plain ES modules: no framework, no bundler, no npm packages
at run time. Every picture and every sound is generated in code (Canvas 2D
and the Web Audio API), so the whole client is about 300 KB of code (about
85 KB gzipped) plus 90 KB of fonts, and makes no requests to other sites.

### Modules

| Module | Responsibility |
|--------|----------------|
| `main.js` | controller: boot, screens (menu, setup, pause, results, Top 10, settings, help), the game loop, catch-up, events → sounds and particles, engine sounds, championship and unlocks, score submission, spatial menu navigation, touch controls |
| `tracks.js` | the twelve tracks (shape, width, grip, scenery, lighting, weather, music, hazards, features) and the cups |
| `track.js` | turns a track description into a sampled centre line with normals, widths, curvature, bridges, drops, ramps and gaps; the racing line; `locate()` (where on the track is a point) |
| `physics.js` | cars, surfaces, driving model, jumps and falls, rigid-body collisions with walls and other cars, respawn |
| `ai.js` | the computer drivers: speed profile, steering, overtaking, mistakes, nitro, rubber band, recovery |
| `race.js` | the grid, countdown, lap counting, positions, finish, results and scores |
| `difficulty.js` | the six difficulty settings |
| `render.js` | the renderer (world tiles, cars, flyover, lighting, weather) and the camera |
| `scenery.js` | the twelve sceneries (colours, textures, barriers, hazards, decoration) and the four lightings |
| `sprites.js` | procedural textures, scenery decoration and car sprites (four body styles) |
| `effects.js` | particles, tyre marks, floating texts, screen shake |
| `hud.js` | player panels, running order, minimap, start lights, messages |
| `input.js` | keyboard (4 players), gamepads, touch; menu navigation events |
| `audio.js` | synthesised sound effects and engines |
| `music.js` | a small sequencer that composes a song per track from a seed and a style |
| `settings.js` | settings, key bindings and progress in `localStorage` |
| `api.js` | the server API |
| `rng.js` | a seeded random number generator |

### Tracks

A track is written as a **rounded polygon**: a list of corner points
`[x, y, r]` in units of 100 px, each corner rounded with radius `r`. The
polygon is turned into straight lines and circular arcs (always a closed
loop, whatever the numbers), which are sampled every 8 px (`DS`). Each
sample gets its position, direction, normal, half width, curvature and
flags: `bridge` (the flyover deck), `drop` (no barrier: water, lava or void
on the left, right or both sides), `ramp` and `gap` (a jump). Ranges are
given as fractions of the lap, so a track can be reshaped without moving
its hazards by hand.

The **racing line** is computed once per track: an offset from the centre
line, relaxed iteratively to reduce the curvature of the path (outside –
apex – outside), clamped to the road. From it the **speed profile** gives
the highest speed at every sample: the corner speed the car can turn at,
then a backward pass that starts braking early enough for every corner.

**Laps** are counted by the distance driven along the track: every step,
`locate()` searches for the car's sample near the previous one (a small
window, so it never jumps to another part of a figure eight), and the
signed difference in track distance is added to the car's total. Driving
backwards subtracts, and a shortcut cannot skip distance. A lap is complete
when the total passes the next multiple of the lap length.

`tools/trackcheck.mjs` verifies every track (closure, total turn, no part
of the road touching another except at the flyover), and
`tools/trackpreview.mjs` draws a contact sheet of all twelve.

### Physics

The simulation runs at a fixed step of 1/120 s, independent of the frame
rate; the renderer interpolates between the last two steps.

* **Driving.** The engine pushes along the heading; rolling and air drag
  slow the car. The tyres remove sideways velocity at a rate set by the
  **grip** of the surface (road, verge, oil, ice, puddle, sand), so the car
  slides when the turn is faster than the grip. The **handbrake** cuts the
  rear grip and turns faster: the tail swings out, and some of the
  sideways speed is turned forwards, so a good drift keeps its speed.
* **Drifting** (slip angle above 0.2 rad at speed) charges the nitro and
  scores drift points, more for long chains.
* **Collisions** are rigid-body impulses at the contact point, with
  restitution and Coulomb friction. Barriers are tested against the four
  corners of the car; cars against each other as two circles each. A hit
  off-centre makes the car spin, much like a pinball off a post.
* **Jumps.** A ramp launches the car upwards (`vz`) in proportion to its
  speed and the track's gravity; while in the air it cannot steer. It must
  land beyond the gap.
* **Falls** (off a drop edge or into a gap) shrink the car away, then
  `respawn()` puts it back on the road a little behind, away from edges and
  with a run-up before a jump, and makes it a ghost (no collisions) for a
  moment.

### Computer drivers

Each computer car has a `Driver` (`ai.js`):

* **Steering**: pure pursuit of a point on the racing line, the look-ahead
  growing with speed, plus a side offset for overtaking or avoiding a car
  ahead.
* **Speed**: the speed profile scaled by the difficulty's pace (and a small
  per-driver spread), braking when above it.
* **Mistakes**: now and then a driver brakes late or turns in early, more
  on the easy levels.
* **Nitro** on long straights, by difficulty.
* **Rubber band**: on the easy levels, drivers far ahead of the best human
  ease off and those far behind push a little harder; on Insane it works
  the other way round and the leaders pull away.
* **Recovery**: a driver that stops moving forwards reverses and turns
  out of it.

`tools/simrace.mjs` races computer drivers on every track headlessly and
reports lap times, falls and wall contacts; the Node tests run the same
races and check that everybody finishes.

### Game loop

`requestAnimationFrame` drives the loop. Each frame:

1. gamepads are polled;
2. the race advances in fixed steps for the elapsed time (at most 14 per
   frame): human controls are read, the computer drivers decide, the
   physics steps, and race events (laps, collisions, jumps, falls, boosts,
   overtakes, finish) are turned into sounds, particles and messages;
3. catch-up runs (several players), and per-car effects are spawned: tyre
   marks, smoke, dust, splashes and nitro flames;
4. the camera follows the human cars (or the leader of the demo race),
   zooming out to keep everyone in view;
5. the renderer draws the world, then the HUD is drawn on top;
6. engine sounds are updated, and the quality is lowered automatically if
   frames take too long.

The menus are HTML over the canvas; while they are open a computer-only
**demo race** runs behind them.

### Rendering

Canvas 2D, in layers:

* **World tiles.** The static world (ground texture, verges, barriers,
  kerbs, road, markings, start line, ramps, decoration such as trees,
  containers or grandstands) is painted on demand into 512 px tiles at
  three levels of detail, kept in an LRU cache, and at most two new tiles
  are painted per frame; until a tile is ready a low-resolution overview of
  the whole track fills in. Textures are patterns anchored in world space,
  so tiles join without seams.
* **Animated ground**: boost pads glow, water shimmers, lava pulses.
* **Tyre marks** (a ring buffer of segments), **cars** with shadows,
  steered front wheels, brake lights and nitro glow, **particles**.
* **The flyover** deck is a separate sprite drawn over the cars below and
  under the cars on it.
* **Lighting**: at night and dusk a darkness layer is drawn with holes cut
  for street lights and headlights; sunset adds a warm tint; a vignette.
* **Weather** in screen space: rain, snow, dust, embers, leaves, petals,
  confetti.
* **HUD**: per player a panel (place, lap, lap time, best lap, nitro) in its
  own corner, the running order, the minimap and the start lights.

The device pixel ratio is capped (2 on high quality, 1.25 on low).

### Audio

Everything is synthesised with the Web Audio API: no audio files.

* **Sound effects** are short oscillator and filtered-noise patches.
* **Engines**: two detuned saws and a sub oscillator through a low-pass
  filter, with simulated gear changes; a band-passed noise for tyre squeal
  follows the slip angle. The human cars always have an engine, plus the
  nearest computer cars, panned by their position on the screen.
* **Music**: `music.js` composes a 16-bar song from the track's seed and a
  style (scale, chord progression, tempo, drum pattern, bass pattern, lead
  and arpeggio voices) and plays it with a look-ahead scheduler. The menu
  and the results have their own tunes.

### Input

`input.js` reads the keyboard (four sets of keys, two keys per action, any
key rebindable), up to four gamepads (analog stick and triggers, one per
player) and touch (on-screen buttons for player 1). Digital steering ramps
in, so a tap gives a small correction and holding gives full lock. In the
menus the arrow keys and the D-pad move the focus to the nearest control in
that direction, so everything works without a mouse.

### Responsive design

The menus are HTML and CSS with `clamp()` sizes, grids that reflow, and
safe-area insets for notched phones. Short landscape screens (phones) get a
compact menu; narrow ones a single column. The camera's zoom depends on the
screen size, the HUD scales with it, and on touch devices the on-screen
controls appear and the minimap moves up out of their way.

### Persistence

The browser keeps the settings, key bindings, unlocked tracks per
difficulty, cups won and the best lap of every track in `localStorage`.
The server keeps only the Top 10 lists.

## Configuration design

Every option exists in three forms, generated from one table in
`internal/config`: a JSON field, a `MINIMOTORS_*` environment variable and a
command line flag. The table also generates the `-h` text. See
[USAGE.md](USAGE.md#configuration) for the full list.

## Tests

* `make test-go`: Go unit tests for the configuration, the score store
  (tokens, plausibility, ranking, atomic files), the HTTP server (headers,
  API, write checks, rate limit) and the sandbox (in a child process).
* `make test-web`: Node.js tests (`node --test`) of the client logic:
  every track is valid, computer drivers finish every track, harder
  difficulties are faster, laps cannot be cut.
* `tools/screenshots.cjs` drives the game in Chromium with Playwright and
  captures the pictures in this documentation.
