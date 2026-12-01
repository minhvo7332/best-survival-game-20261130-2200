# best-survival-game-20261130-2200

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/minhvo7332/best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/minhvo7332/best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

## Emberkeep — chop, craft and hold the fire through seven nights

Emberkeep is a complete top-down 2D survival game in plain static files — no build step, no network requests, no assets to download. You are the keeper of a small clearing. By day you chop pines for wood, mine boulders for stone and pick berry bushes for berries; by night you hold the campfire against what comes out of the dark. Survive the dawn of day 8 to win.

**Seven Nights mode.** Days last 75 seconds, nights 45. Each night spawns more threats than the last: grey wolves from night 1, weaving dusk bats from night 2, building-smashing cragfiends from night 4, and on night 7 the Ember Wraith boss (320 health, a telegraphed slam) with escorts.

**Gather and build.** Three resources — wood, stone, berries — feed four buildings: the Campfire (warmth, light, cooking), the Palisade Wall (blocks threats), the Spike Trap (wounds anything that steps on it) and the Torch (a small circle of warmth and light). Berry bushes regrow after 40 seconds.

**Stay alive.** Health, hunger and warmth are all tracked. Hunger drains over about five minutes; berries restore 14, roast restores 42, and cooking roast at a campfire costs 3 berries. At night the cold drains health unless you stand inside a fire's warmth. Dawn restores 12 health.

**Feel.** A firelight lightmap — night darkness pierced only by fires, torches and the keeper — with flickering flames, drifting embers, hit sparks, floating damage text, a screen-space boss bar and fully procedural WebAudio sound effects. Title, play, pause, game-over and victory screens, with a best score kept between runs.

## Controls

- **WASD / arrows** — move
- **Click / Space** — swing the axe
- **1–4** — choose a building, then click to place it (Esc or right-click cancels)
- **Q** — eat a berry · **F** — eat roast · **C** — cook at a campfire
- **P** — pause

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser.

## Layout

- `game/index.html`, `game/styles.css` — the page and its chrome
- `game/src/config.js` — every tuning number in one place
- `game/src/world.js` — the rules and the simulation (runs headless under Node)
- `game/src/render.js` — canvas rendering, camera and the night lightmap
- `game/src/input.js`, `game/src/audio.js` — keyboard/mouse and procedural sound
- `game/src/shots.js` — the four deterministic screenshot scenes
- `game/src/main.js` — the loop and the screen state machine
- `game/src/random.js` — the seeded generator
- `screenshots/` — day, night, build and boss scenes (1280×720, seed 7)
- `main.ts` — the hand-in program: copies `game/` + `screenshots/` to the output directory and writes `dossier.json`
- `serve.ts` — the local static server (port 8080)

## Screenshots

Deterministic scenes staged from the real rules through a URL query (`?shot=day|night|build|boss&seed=7`): midday chopping by the campfire, night 4 in the firelight, a wall ghost with a full pack, and the night-7 boss with its slam telegraph.

---

<sub>Entered on [make.fun](https://make.fun/?ref=ice777&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
