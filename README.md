# Minimotors

Tiny cars, big drifts. A top-down racing game for the browser: throw
miniature cars sideways through twelve circuits against computer drivers
that follow the racing line, or against up to three friends on the same
keyboard.

![Minimotors](docs/images/menu.jpg)

| | |
|---|---|
| ![Meadow Mile](docs/images/race-meadow.jpg) | ![Four players at the Grand Prix](docs/images/race-4players.jpg) |
| ![Neon Nights, two players, the flyover](docs/images/race-neon.jpg) | ![Magma Ring at night](docs/images/race-volcano.jpg) |
| ![Harbor Run in the rain](docs/images/race-harbor.jpg) | ![Frostbite Pass](docs/images/race-glacier.jpg) |
| ![Track selection](docs/images/setup.jpg) | ![Results and Top 10 entry](docs/images/results.jpg) |
| ![Settings: players and cars](docs/images/settings-cars.jpg) | ![On a phone](docs/images/phone.jpg) |

## Features

* **Drifting physics**: grip that depends on the surface, a handbrake
  that swings the tail out, nitro charged by drifting, and rigid-body
  collisions where cars bounce and spin off barriers and each other
  depending on where they hit.
* **Computer drivers** that follow a computed racing line with a braking
  profile for every corner, overtake, use nitro, make mistakes and recover.
* **Up to four players** on one keyboard (arrows, WASD, TFGH, IJKL), each
  with a gamepad if they like, on one shared screen that zooms to keep
  everybody in view. Touch controls on phones and tablets.
* **Twelve tracks** in twelve sceneries: meadow, dunes, a rainy harbour,
  ice, autumn woods, a neon figure eight with a flyover, a lava ring at
  night, a beach, a toy box, the moon (low gravity), candy land and a
  stadium. Jumps, water, lava, oil, puddles, sand, ice and boost pads.
* **Quick race, championship** (four cups) **and time trial**; tracks and
  cups unlock as you win.
* **Six difficulties**: Super Easy, Easy, Normal, Hard, Super Hard and
  Insane, each with its own Top 10 list on the server.
* **Graphics drawn in code**: textured scenery, kerbs and barriers, tyre
  marks, smoke, dust, splashes, sparks, nitro flames, night lighting with
  headlights, weather, a minimap and a demo race behind the menu.
* **Music for every track**, composed procedurally, synthesised engines
  with gear changes and tyre squeal, and sound effects.
* **Settings**: every key for every player, gamepad per player, names,
  colours and car styles, menu themes, lighting, camera, quality, effects,
  volumes.
* **English and Swedish**: follows the browser, or pick a flag in the top
  right corner
* **One static Go binary** with the client embedded. Configure it with
  flags, environment variables or a JSON file; any port, HTTP or HTTPS,
  certificate hot reload, HTTP→HTTPS redirect with ACME support.
* **Hardened**: privilege drop, capabilities, `no_new_privs`, Landlock,
  seccomp, a locked-down systemd unit, SELinux and AppArmor policies.
* **Arcade ready**: one command adds it to
  [arcadelauncher](https://github.com/rom/arcadelauncher).

## Quick start

```bash
make build
```

```bash
./bin/minimotors
```

Then open <http://localhost:8080/>. Other ports and options:

```bash
./bin/minimotors -port 9000
```

```bash
./bin/minimotors -h
```

Needs Go 1.24+ to build; the binary runs on any Linux without
dependencies.

Install as a hardened service with HTTPS (self-signed certificate):

```bash
sudo scripts/install.sh -c -e
```

For a Let's Encrypt certificate:

```bash
sudo scripts/letsencrypt.sh -d game.example.com -m you@example.com
```

Add it to the arcade launcher:

```bash
scripts/arcade-add.sh ../arcadelauncher
```

## Controls

| | Player 1 | Player 2 | Player 3 | Player 4 | Gamepad |
|---|---|---|---|---|---|
| Drive | ↑ ↓ ← → | W S A D | T G F H | I K J L | triggers, stick |
| Drift | R-Shift or Space | Q | R | U | X or RB |
| Nitro | `/` or Enter | E | Y | O | Y or LB |
| Pause | Esc or P | | | | Start |

All keys can be changed in Settings. Details in [docs/USAGE.md](docs/USAGE.md#controls).

## Documentation

* [Usage](docs/USAGE.md): playing, every configuration option, the HTTP API
* [Installation](docs/INSTALL.md): systemd, TLS, ports 80/443, reverse proxies
* [Security](docs/SECURITY.md): the hardening layers
* [Design](docs/DESIGN.md): architecture of the server and the client,
  tracks, physics, computer drivers, rendering, audio
* [Arcade](docs/ARCADE.md): running in the arcade launcher

## Repository

```
cmd/minimotors/    server entry point
internal/config    flags, environment, JSON file
internal/server    HTTP, TLS, API, security headers
internal/scores    Top 10 store, signed round tokens
internal/harden    Landlock, seccomp, capabilities, user switch
web/               the game (HTML, CSS, JavaScript modules), embedded
test/web/          tests of tracks, physics, computer drivers (Node.js)
tools/             track checks, headless AI races, screenshots
configs/           example configuration
deploy/            systemd, SELinux, AppArmor, arcade catalog entry
scripts/           certificates, installation, arcade integration
docs/              documentation
```

`make test` runs the Go and JavaScript tests; `make dev` serves the client
from disk for quick changes. With `make dev` running,
`node tools/screenshots.cjs` (Playwright) captures the pictures above.

## License

GPL-3.0, see [LICENSE](LICENSE). The bundled fonts (Orbitron, Inter) are
under the SIL Open Font License; their licences are in `web/fonts/`.
