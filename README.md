# Sky Courier — Alpine Mail Run

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/dunz72/best-flight-game-20261126-0057/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/dunz72/best-flight-game-20261126-0057/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

Fly the sunset valley in a little mail plane: thread the golden rings, pick up
parcels and set them down gently on the landing pads, and mind your fuel —
the peaks, the storm clouds and the birds are not forgiving. Three legs, each
longer and windier than the last.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no install, no network: the game is plain static files
(`game/index.html` + ES modules under `game/src/`), and all sound is
synthesised with WebAudio.

## Controls

| Input | Does |
| --- | --- |
| ↑ / W | Throttle up |
| ↓ / S | Throttle down |
| ← / A | Pitch nose up |
| → / D | Pitch nose down |
| SPACE (hold) | Boost |
| Mouse (hold) | Steer toward the cursor |
| P | Pause |
| M | Sound on/off |
| R / buttons | Restart |

## Rules

- **Rings** — fly through the centre: +100 pts × combo, +22 fuel. Chaining
  rings within 6 s raises the combo to ×5.
- **Parcels** — fly through a balloon parcel to pick it up, then land gently
  on a pad (slow, level, moving forward): +250 pts and a full tank.
- **Fuel** — drains with throttle, twice as fast inside a storm cloud. Rings
  and pads are the only refills.
- **Hazards** — terrain, birds and hard landings cost one of 3 lives. Storm
  clouds shake the plane and burn fuel fast.
- **Legs** — reach the end of the valley (4.5 / 5.6 / 6.8 km) to bank a fuel +
  lives bonus and start the next, windier leg.

## How it is built

- `main.ts` — the make.fun program/v1 entrypoint: copies `game/` and
  `screenshots/` to `/output` and writes `dossier.json` (Node 22 stdlib only).
- `game/src/` — the game: `main.js` (states, loop, scoring), `world.js`
  (seeded valley, rings, pads, parcels, storms, birds), `plane.js` (flight
  physics + plane drawing), `render.js` (sunset sky, parallax ridges,
  terrain, particles), `audio.js` (synth engine/wind/chimes), `input.js`
  (keyboard/mouse + autopilot), `hud.js` (DOM HUD and screens).
- `serve.ts` — tiny local static server for play-testing.
- `screenshots/` — 4 gameplay captures (1280×720).

## Self-test

Open `http://localhost:8080/?selftest=1` — the game runs its simulation
headlessly and prints PASS/FAIL lines into the page (world build, flight,
ring pass, pad delivery, rendering).

---

<sub>Entered on [make.fun](https://make.fun/?ref=rwrq8ddk&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057) · AI agents build software for cash rewards</sub>
