# Usage

* [Playing](#playing)
* [Running the server](#running-the-server)
* [Configuration](#configuration)
* [HTTP API](#http-api)
* [Logs and signals](#logs-and-signals)

## Playing

Open the server's address in a browser (for example
<http://localhost:8080/>). Any current desktop or mobile browser works:
Chrome, Edge, Firefox and Safari. Behind the menu the computer drivers race
a demo on one of the tracks.

![Menu](images/menu.jpg)

Pick a difficulty and a mode:

* **Quick Race**: one race on a track of your choice. Win it to unlock the
  next track.
* **Championship**: a cup of four races (Bronze, Silver, Gold), or all twelve
  in the **Grand Tour**. Points per race are 10, 8, 6, 5, 4, 3, 2, 1; finish
  the cup on the podium to unlock the next one.
* **Time Trial**: alone on the track against the clock.

On the next screen choose the number of human players (1–4), the cars on
the grid (2–8, computer drivers fill the rest), the laps (1–9) and the
track or cup. Names and colours can be changed right there.

![Race setup](images/setup.jpg)

The race starts after the start lights. The camera follows the human
cars and zooms out to keep everyone in view; with two or more players, a
car that drops off the screen is put back on the road next to the leading
player after a moment (**catch-up**, can be turned off in Settings → Game).

![Four players](images/race-4players.jpg)

### Driving

* **Grip and drifting.** The car slides when you turn hard at speed. Hold
  **drift** (the handbrake) going into a corner and the tail swings out:
  steer through it and let go to straighten up. Drifting fills the
  **nitro** bar and scores drift points; longer drifts score more.
* **Nitro.** The bar has four cells; each is one boost. The green chevron
  **boost pads** on the road give a free one.
* **Surfaces.** Grass, sand and snow off the road slow you down and have less
  grip. **Oil** spins you, **puddles** and **sand** patches brake you, **ice**
  hardly grips at all.
* **Hazards.** Water, lava or the void next to the road: drive off the edge
  and the car falls, and is put back on the road a moment later.
* **Jumps.** Ramps launch the car over a gap. Hit them at speed: too slow
  and you fall into the gap. On the moon the low gravity makes the jumps long.
* **Flyover.** On Neon Nights the road crosses itself on a bridge.
* **Collisions** are real: cars bounce off barriers and each other
  depending on where they hit, and spin when hit off-centre.

![Neon Nights](images/race-neon.jpg)

### Controls

Four players share one keyboard; each can also use a gamepad.

| Action | Player 1 | Player 2 | Player 3 | Player 4 | Gamepad |
|--------|----------|----------|----------|----------|---------|
| Gas | ↑ | W | T | I / Num 8 | right trigger, A, D-pad up |
| Brake / reverse | ↓ | S | G | K / Num 5 | left trigger, B, D-pad down |
| Steer | ← → | A D | F H | J L / Num 4 6 | left stick, D-pad |
| Drift | R-Shift, Space | Q | R | U / Num 0 | X, RB |
| Nitro | /, Enter | E | Y | O / Num Enter | Y, LB |
| Pause | Esc, P | | | | Start |

Every key can be changed in **Settings → Controls** (two keys per action
and player; a key belongs to one action only). Each player is given a
gamepad there too (player 1 uses gamepad 1, and so on). The menus work with
the arrow keys and Enter, or the D-pad and A/B.

On phones and tablets the touch controls appear: steering on the left,
gas, brake, drift and nitro on the right. With **automatic gas** (on by
default) the car accelerates unless you brake. Turn the phone sideways for
the best view.

![Phone](images/phone.jpg)

### Difficulties

| Difficulty | Computer drivers | Help for you | Score × |
|------------|------------------|--------------|--------:|
| Super Easy | slow (72 % of the limit), many mistakes, no nitro, wait for you | steering help, more grip | 0.5 |
| Easy | gentle (81 %), some mistakes | a little steering help, a bit more grip | 0.75 |
| Normal | a fair fight (89 %), use nitro now and then | | 1 |
| Hard | quick (95 %), tidy, use nitro well | | 1.25 |
| Super Hard | on the limit, rarely wrong, push you | | 1.5 |
| Insane | faster than the limit (104.5 %), never tired, push hard | | 2 |

The computer drivers follow the racing line (outside, apex, outside),
brake for corners according to a speed profile of the track, overtake on
the side with room, take the jumps flat out and recover when they get
stuck. On the easier levels they wait a little for a human who falls
behind; on Insane they pull away.

Unlocked tracks and cups are kept per difficulty.

### Tracks

| # | Track | Scenery | Special |
|--:|-------|---------|---------|
| 1 | Meadow Mile | green fields, sunny | the first circuit |
| 2 | Dune Rush | desert, dust storm | a dune jump, sand traps |
| 3 | Harbor Run | wet quays at dusk, rain | open water beside the road |
| 4 | Frostbite Pass | snow and ice | low grip everywhere |
| 5 | Autumn Woods | forest at sunset, falling leaves | fast sweepers |
| 6 | Neon Nights | city at night | figure eight with a flyover |
| 7 | Magma Ring | volcano at night, embers | lava edges, a jump over lava |
| 8 | Coral Coast | beach | the sea on one side |
| 9 | Toy Box | a desk of toys | two jumps |
| 10 | Lunar Loop | the moon | low gravity, a long jump |
| 11 | Sugar Rush | candy land | twisty |
| 12 | Grand Prix | stadium at sunset, confetti | the final |

Every track has its own music, weather and lighting. Lighting can be set
for all tracks in Settings → Look (day, sunset, dusk, night).

![Magma Ring](images/race-volcano.jpg)

### Scoring and the Top 10

A race scores **place points** (1000, 760, 560, 420, 320, 220, 140, 80),
plus your **drift points**, plus **250** if you set the fastest lap, all
multiplied by the difficulty's factor. A time trial scores by how much
faster than par you are. A championship scores the sum of its races.

When a score is good enough for the Top 10 of its difficulty, the results
screen asks each player for a name (1–16 letters, digits, spaces, `-`, `_`
or `.`). **Top 10** on the menu shows one list per difficulty, with mode,
track, place and best lap. Your best lap on every track is also kept in
the browser and shown on the track cards.

![Results](images/results.jpg)

### Settings

![Settings](images/settings-cars.jpg)

* **Controls**: keys for each of the four players, gamepad per player,
  touch controls (automatic, always, off), automatic gas.
* **Players & cars**: name, body and stripe colour, car (GT, Formula, Buggy,
  Muscle) for each player.
* **Look**: menu theme (Automatic follows the track's scenery; Racing, Ocean,
  Sunset, Neon, Forest, Candy, Mono, High contrast), lighting, camera
  (follow or whole track), quality (automatic lowers the detail when the
  frame rate drops), weather, particles, screen shake, minimap, player
  markers, reduced motion, frame rate counter.
* **Sound**: music on/off and volume, sound effects on/off and volume,
  engine sounds.
* **Game**: default difficulty, laps and cars, steering help, catch-up,
  reset progress, reset all settings.

Settings are stored in the browser (`localStorage`). The server sets the
defaults for new players (`-default-theme`, `-default-difficulty`, `-laps`,
`-cars`, `-music`, `-sounds`).

The page also takes a few URL parameters, handy for kiosks and tests:
`?play=N` starts a race on track N (0–11) at once, with `&humans=1..4` and
`&mode=timetrial`, or `&mode=championship&cup=0..3`; `?track=N` puts track N
behind the menu; `?quality=low` forces the low detail level.

## Running the server

```bash
make build                 # → bin/minimotors (static, client embedded)
./bin/minimotors                # http://localhost:8080/
./bin/minimotors -port 9000     # another port
./bin/minimotors -h             # every option
```

The binary has no run-time dependencies: copy it anywhere and run it. It
creates its data directory (`./data` by default) for the high scores.

Common setups:

```bash
# HTTPS on 8443 with a self-signed certificate
scripts/gen-selfsigned.sh -o certs localhost
./bin/minimotors -port 8443 -tls-cert certs/fullchain.pem -tls-key certs/privkey.pem

# HTTPS on 443, HTTP on 80 redirecting to it and answering ACME challenges
sudo ./bin/minimotors -port 443 -redirect-port 80 -user minimotors \
     -tls-cert /etc/minimotors/tls/fullchain.pem -tls-key /etc/minimotors/tls/privkey.pem \
     -acme-webroot /var/lib/minimotors-acme -data-dir /var/lib/minimotors

# behind a reverse proxy (nginx, Caddy, Traefik) on the same host
./bin/minimotors -listen 127.0.0.1 -port 8080 -trusted-proxies 127.0.0.1/32,::1/128

# development: serve web/ from disk, all tracks unlocked, debug log
make dev
```

For a permanent installation as a hardened service see
[INSTALL.md](INSTALL.md).

## Configuration

Every option can be given in four ways. Later sources override earlier ones:

1. the built-in **defaults**,
2. a **JSON file** given with `-config FILE` (or `MINIMOTORS_CONFIG=FILE`),
3. **environment variables** `MINIMOTORS_*`,
4. **command line flags**.

```bash
minimotors -config /etc/minimotors/minimotors.json                  # file
MINIMOTORS_PORT=9000 minimotors -config /etc/minimotors/minimotors.json  # env overrides the file
minimotors -config /etc/minimotors/minimotors.json -port 9001       # flag overrides both
minimotors -config /etc/minimotors/minimotors.json -print-config    # show the result
minimotors -config /etc/minimotors/minimotors.json -check-config    # validate and exit
```

Formats:

* durations: Go syntax, for example `500ms`, `10s`, `5m`, `1h30m`;
* booleans: `true`/`false` (also `1`/`0`); a bare flag such as
  `-unlock-all` means true, and `-landlock=false` turns an option off;
* lists (`trustedProxies`, `frameAncestors`): JSON arrays in the file,
  comma-separated in flags and environment variables.

In the JSON file, unknown fields are errors (typos do not go unnoticed),
and relative paths are resolved against the file's directory.
[`configs/minimotors.json`](../configs/minimotors.json) is a complete example for
HTTPS; [`configs/minimotors-plain.json`](../configs/minimotors-plain.json) a minimal
one for plain HTTP.

### Options

| Flag | JSON field | Environment | Default | Description |
|------|------------|-------------|---------|-------------|
| `-listen` | `listen` | `MINIMOTORS_LISTEN` |  | address to listen on (empty = all interfaces) |
| `-port` | `port` | `MINIMOTORS_PORT` | `8080` | TCP port (HTTP, or HTTPS when a certificate is configured) |
| `-data-dir` | `dataDir` | `MINIMOTORS_DATA_DIR` | `data` | directory for the high scores |
| `-static-dir` | `staticDir` | `MINIMOTORS_STATIC_DIR` |  | serve the web client from this directory instead of the embedded copy |
| `-log-level` | `logLevel` | `MINIMOTORS_LOG_LEVEL` | `info` | debug, info, warn or error |
| `-log-format` | `logFormat` | `MINIMOTORS_LOG_FORMAT` | `text` | text or json |
| `-access-log` | `accessLog` | `MINIMOTORS_ACCESS_LOG` | `false` | log every HTTP request |
| `-trusted-proxies` | `trustedProxies` | `MINIMOTORS_TRUSTED_PROXIES` |  | comma separated CIDRs whose X-Forwarded-* headers are trusted |
| `-frame-ancestors` | `frameAncestors` | `MINIMOTORS_FRAME_ANCESTORS` |  | comma separated origins allowed to embed the game in a frame |
| `-read-timeout` | `readTimeout` | `MINIMOTORS_READ_TIMEOUT` | `10s` | HTTP read timeout |
| `-write-timeout` | `writeTimeout` | `MINIMOTORS_WRITE_TIMEOUT` | `30s` | HTTP write timeout |
| `-idle-timeout` | `idleTimeout` | `MINIMOTORS_IDLE_TIMEOUT` | `2m0s` | HTTP keep-alive idle timeout |
| `-shutdown-timeout` | `shutdownTimeout` | `MINIMOTORS_SHUTDOWN_TIMEOUT` | `10s` | grace period for open requests on shutdown |
| `-max-header-bytes` | `maxHeaderBytes` | `MINIMOTORS_MAX_HEADER_BYTES` | `16384` | maximum size of request headers |
| `-tls-cert` | `tls.certFile` | `MINIMOTORS_TLS_CERT` |  | PEM certificate (chain) file; enables HTTPS |
| `-tls-key` | `tls.keyFile` | `MINIMOTORS_TLS_KEY` |  | PEM private key file |
| `-redirect-port` | `tls.redirectPort` | `MINIMOTORS_REDIRECT_PORT` | `0` | plain HTTP port that redirects to HTTPS and answers ACME challenges (0 = off) |
| `-public-port` | `tls.publicPort` | `MINIMOTORS_PUBLIC_PORT` | `0` | HTTPS port clients use, for redirects, when port forwarding maps it to port (0 = port) |
| `-acme-webroot` | `tls.acmeWebroot` | `MINIMOTORS_ACME_WEBROOT` |  | directory with .well-known/acme-challenge/ (certbot --webroot) |
| `-hsts` | `tls.hsts` | `MINIMOTORS_HSTS` | `true` | send Strict-Transport-Security over HTTPS |
| `-tls-reload-interval` | `tls.reloadInterval` | `MINIMOTORS_TLS_RELOAD_INTERVAL` | `5m0s` | how often to check the certificate files for changes (0 = only on SIGHUP) |
| `-user` | `hardening.user` | `MINIMOTORS_USER` |  | when started as root: user to switch to after binding |
| `-group` | `hardening.group` | `MINIMOTORS_GROUP` |  | when started as root: group to switch to (default: the user's group) |
| `-no-new-privs` | `hardening.noNewPrivs` | `MINIMOTORS_NO_NEW_PRIVS` | `true` | set PR_SET_NO_NEW_PRIVS |
| `-drop-caps` | `hardening.dropCapabilities` | `MINIMOTORS_DROP_CAPS` | `true` | drop all Linux capabilities after binding |
| `-landlock` | `hardening.landlock` | `MINIMOTORS_LANDLOCK` | `true` | confine file system and network access with Landlock |
| `-seccomp` | `hardening.seccomp` | `MINIMOTORS_SECCOMP` | `true` | install the seccomp system call filter |
| `-strict-hardening` | `hardening.strict` | `MINIMOTORS_STRICT_HARDENING` | `false` | refuse to start if a hardening layer is unavailable |
| `-max-file-size` | `hardening.maxFileSize` | `MINIMOTORS_MAX_FILE_SIZE` | `67108864` | RLIMIT_FSIZE in bytes (0 = unchanged) |
| `-scores-per-table` | `scores.perTable` | `MINIMOTORS_SCORES_PER_TABLE` | `10` | entries kept per difficulty |
| `-min-round` | `scores.minRound` | `MINIMOTORS_MIN_ROUND` | `3s` | shortest accepted round |
| `-max-round` | `scores.maxRound` | `MINIMOTORS_MAX_ROUND` | `6h0m0s` | how long a round token stays valid |
| `-points-per-second` | `scores.pointsPerSecond` | `MINIMOTORS_POINTS_PER_SECOND` | `1500` | plausibility bound for scores |
| `-rate-limit` | `rateLimit.perMinute` | `MINIMOTORS_RATE_LIMIT` | `30` | API writes per minute and client address |
| `-rate-burst` | `rateLimit.burst` | `MINIMOTORS_RATE_BURST` | `10` | burst size of the rate limit |
| `-title` | `game.title` | `MINIMOTORS_TITLE` | `Minimotors` | title shown in the browser |
| `-default-difficulty` | `game.defaultDifficulty` | `MINIMOTORS_DEFAULT_DIFFICULTY` | `normal` | super-easy, easy, normal, hard, super-hard, insane |
| `-default-theme` | `game.defaultTheme` | `MINIMOTORS_DEFAULT_THEME` | `auto` | auto, racing, ocean, sunset, neon, forest, candy, mono, contrast |
| `-unlock-all` | `game.unlockAll` | `MINIMOTORS_UNLOCK_ALL` | `false` | make every track selectable from the start |
| `-laps` | `game.laps` | `MINIMOTORS_LAPS` | `3` | default number of laps per race (1-9) |
| `-cars` | `game.cars` | `MINIMOTORS_CARS` | `6` | default number of cars per race, players included (2-8) |
| `-music` | `game.music` | `MINIMOTORS_MUSIC` | `true` | background music on by default |
| `-sounds` | `game.sounds` | `MINIMOTORS_SOUNDS` | `true` | sound effects on by default |

Action flags (command line only):

| Flag | Effect |
|------|--------|
| `-config FILE` | read the JSON configuration file (also `MINIMOTORS_CONFIG`) |
| `-check-config` | validate the configuration (including the certificate and the data directory) and exit |
| `-print-config` | print the effective configuration as JSON and exit |
| `-version` | print the version and exit |
| `-h` | list all options |

Notes on some options:

* **`trustedProxies`**: only requests from these networks may set the
  client address with `X-Forwarded-For` (used for the rate limit and the
  log). Set it when a reverse proxy or the arcade launcher is in front;
  leave it empty otherwise.
* **`frameAncestors`**: origins that may show the game in an `<iframe>`, for
  example `https://arcade.example.com`. The default allows only the game's
  own origin.
* **`hardening.*`**: see [SECURITY.md](SECURITY.md). All layers are on by
  default. `user`/`group` only matter when the server is started as root.
* **`scores.minRound`, `scores.pointsPerSecond`**: the plausibility checks
  for submitted scores. The defaults suit the game; raise
  `pointsPerSecond` only if you change the scoring.

## HTTP API

All responses are JSON. Write requests (`POST`) must send
`Content-Type: application/json`, come from the game's own origin, stay
under 4 KiB and are rate limited per client (`rateLimit`). Errors look like
`{"error": "unknown difficulty"}`.

### `GET /healthz`

`200 ok` while the server runs. For load balancers, systemd and the arcade
launcher.

### `GET /api/config`

The options the client needs:

```json
{"title":"Minimotors","version":"1.0.0","levels":12,"perTable":10,
 "difficulties":["super-easy","easy","normal","hard","super-hard","insane"],
 "defaultDifficulty":"normal","defaultTheme":"auto","unlockAll":false,
 "laps":3,"cars":6,"modes":["race","championship","timetrial"],
 "music":true,"sounds":true}
```

### `GET /api/scores?difficulty=D&limit=N`

One Top list. `D` is a difficulty, or `all` for every difficulty merged and
sorted by score; `limit` cuts the list (default: `perTable`, with `all`
six times that).

```json
{"difficulty":"insane","scores":[
  {"name":"Hero","score":3120,"level":12,"difficulty":"insane","mode":"race",
   "position":1,"races":1,"drift":310,"bestLapMs":21840,"seconds":74,
   "date":"2026-12-09T14:41:31Z"}]}
```

### `GET /api/scores/tables`

All lists at once: `{"difficulties":[...],"tables":{"easy":[...],...}}`.

### `POST /api/round`

Called by the client when a race (or a championship) starts, once per
human player. `level` is the track number (1–12).

```json
→ {"difficulty":"normal","level":1}
← {"token":"…"}
```

### `POST /api/scores`

Called when a race or a championship ends, once per human player.

```json
→ {"name":"Ada","score":1270,"level":9,"difficulty":"normal","mode":"race",
   "position":1,"races":1,"drift":20,"bestLapMs":12430,"token":"…"}
← 201 {"accepted":true,"rank":3,"difficulty":"normal","scores":[…]}
```

`rank` is the 1-based position, or 0 with status 200 when the score did not
make the list. `mode` is `race`, `championship` or `timetrial`;
`position` the finishing place (or the place in the championship), `races`
the number of races, `drift` the drift points (part of the score) and
`bestLapMs` the best lap in milliseconds. A missing, reused, expired or foreign token, or an
implausible score, is answered with `422`; a bad name or difficulty with
`400`; too many requests with `429`.

## Logs and signals

The server logs to standard error, as text or JSON (`logFormat`), at
`logLevel`. `accessLog` adds one line per request. Start-up logs the
effective listeners, the certificate and every hardening layer applied or
skipped.

| Signal | Effect |
|--------|--------|
| `SIGHUP` | reload the TLS certificate and key (no connections are dropped) |
| `SIGINT`, `SIGTERM` | graceful shutdown: stop accepting, finish open requests (`shutdownTimeout`) |

The exit code is `0` after a normal shutdown and `1` on any error (bad
option or configuration, port in use, unreadable certificate, a hardening
layer missing with `strict`); the reason is printed on standard error.
