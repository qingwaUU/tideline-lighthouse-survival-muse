[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/qingwaUU/tideline-lighthouse-survival-muse/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/qingwaUU/tideline-lighthouse-survival-muse/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

# TIDELINE · Lighthouse Survival

You wash up on Cape Vesper at low tide. Search the wreck, the main island and the east lookout, find all three beacon parts, build a bridge and a shelter out of driftwood, light the lighthouse after dark, and hold out by the campfire until the rescue boat finds your light.

Screenshots in `screenshots/` are real renders of this code, captured in headless Chrome while driving the game through its states (night holdout, bridge building, rescue approach, rescued).

## Play

Unzip and open `game/index.html` in desktop Chrome or Edge. Fully offline, no install, no network. The interface is in English; a full run takes about two minutes.

- **WASD or arrow keys** to move, **E** to interact, **F** to eat berries.
- Click the ground to walk there; click a resource or a build site to walk over and use it.
- Wood, berries and beacon parts are marked amber, coral and cyan.
- The western shoal floods at high tide. Gather 3 wood and build the bridge at the flag to cross at any tide.
- Another 3 wood builds a shelter. Staying by the fire keeps the night creatures away, and restores health while you still have hunger to spare.
- Once you have all three parts, interact at the lighthouse to send the signal. The rescue boat closes in after dark.
- Press **R** to restart after the game ends. Sound can be toggled top right.

## Build the make.fun game output

Requires Node.js 22.18 or later. From this directory:

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

Windows PowerShell:

```powershell
$env:MAKEFUN_OUTPUT_DIR = 'out'
node main.ts
```

The output directory holds the game, four real gameplay screenshots and the `dossier.json` built by the official kit library. This repository is the contest entry: a public repo created after the competition opened, with the program at `main.ts` in its root.

## Credits

Original game, graphics and synthesized sound effects. The make.fun game library is from the contest kit.
