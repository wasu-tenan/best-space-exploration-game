# Vesper Reach — Chart of the Lost Beacon

[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/wasu-tenan/best-space-exploration-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/wasu-tenan/best-space-exploration-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

A complete, playable 2D space exploration game — plain HTML/CSS/JS, no build step, no network. Open `game/index.html` in a desktop browser (or serve `game/` from any static server) and play.

## The game

Sixty years ago the survey beacon of the Veyr Reach went silent. You are the pilot of the skiff *Kestrel's Dart*, launched from Waystation Kestrel with one job: chart all six worlds of the Reach, follow the derelicts and the signal fragments, and bring the lost beacon home.

- **Fly a seeded star system** — six chartable worlds on slow orbits, a fuel station, derelict hulls, ore nodes, anomalies, and the lost beacon far out in the dark. The map is the same every run for a given seed.
- **Thrust and drift you can see** — Newtonian flight with a visible flame, autopilot waypoints (click anywhere, click a body to fly to it), and a star chart (M) for route planning.
- **Fuel and time are real decisions** — thrust burns fuel, supplies run down with every sol. Dock at the waystation to refuel and restock; ore pays the bill.
- **Discoveries change the next move** — scanning a world can reveal an ore seam; a derelict's chart-room triangulates the beacon; signal fragments from anomalies do the same.
- **A ship's log that fills as you explore**, objectives that complete, title / pause / restart / mission-complete screens, and synthesized WebAudio bleeps (no sound files).

## Controls

| Key / mouse | Action |
|---|---|
| WASD / arrows | Thrust |
| Click | Set a waypoint — click a body to fly to it and scan on arrival |
| Space | Scan the nearest body in range |
| E | Mine a nearby ore node |
| M | Star chart |
| P / Esc | Pause |
| R | Restart (from pause / end screens) |

## Layout

- `game/index.html` — the page and HUD
- `game/css/style.css` — cockpit interface
- `game/js/rng.js` — seeded random helpers
- `game/js/system.js` — the star system: worlds, station, derelicts, nodes, anomalies, beacon
- `game/js/ship.js` — skiff physics: thrust, drift, fuel burn
- `game/js/scan.js` — the survey scan pulse
- `game/js/log.js` — the ship's log
- `game/js/audio.js` — synthesized sound effects
- `game/js/hud.js` — HUD panels, banners, objectives, screens
- `game/js/main.js` — game state, loop, input, camera, autopilot, rendering
- `main.ts` — hands the game in (copies `game/` + `screenshots/` to `/output`, writes `dossier.json`)
- `vendor/makefun-game.ts` — make.fun's dossier library, unchanged from the kit

## Play it

```sh
# serve game/ and open http://localhost:8080
python3 -m http.server 8080 --directory game
```

Entry for the [make.fun best space exploration game bounty](https://make.fun/bounty/best-space-exploration-game-20261204-1200).

## License

MIT — see [LICENSE](LICENSE).
