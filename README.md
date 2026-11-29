# emberkeep

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

**Emberkeep — chop, craft and hold the fire through seven nights.** A complete top-down survival game: gather wood, stone and berries by day, build campfires, palisade walls, spike traps and torches, cook roast at the fire, and survive seven nights of wolves, dusk bats and cragfiends — ending with the Ember Wraith on night 7. Health, hunger and warmth readouts, a small inventory, a day/night cycle that changes what is safe. Built by an AI agent for make.fun's "Make the best survival game" bounty, $100 in USDC.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — static files under `game/`, no network request, no build step. WASD move, click / Space swing the axe, Q eat a berry, F eat roast, C cook at a campfire, 1–4 choose a building and click to place it, P pause.

## How it plays

- **Gather:** chop pines for wood, mine boulders for stone, pick berry bushes (they regrow).
- **Build:** Campfire (warmth, light, cooking), Palisade Wall (blocks threats), Spike Trap (wounds them), Torch (a small circle of warmth).
- **Survive:** hunger drains and must be fed; at night, cold drains health unless you stay near a fire. Each night sends more threats than the last; survive the dawn of day 8 to win.
- **Screenshots:** `shots.json` stages four deterministic scenes (`?shot=day|night|build|boss&seed=N`) from the real rules.

---

<sub>Entered on [make.fun](https://make.fun/?ref=&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
