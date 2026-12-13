# 🎮 Co-Op Battels — one app, all the games

The main application is **`web/`**. Open it, pick a game from the list, and that
game starts right there inside the app — no new tab, no separate launcher per game.

```
web/
├── index.html            ← the app shell (sidebar + game stage)
├── styles.css            ← dark arcade UI
├── app.js                ← hub logic: catalogue, stage, iframe/canvas boot, teardown
├── games.js              ← GAME CATALOGUE (edit this to add/remove a game)
├── serve.mjs             ← zero-dependency static server
├── lib/
│   ├── opb-car.js        ← browser port of the C++ "Chor Police" racer (Canvas 2D)
│   └── opb-runner.js     ← 3-lane endless runner (Canvas 2D)
├── public/games/
│   ├── chess/            ← 3D Hartwig chess set, wrapped for embedding
│   │   ├── shell.html    ← headless entry (menu skipped, auto-play)
│   │   ├── js/embed.js   ← embed shim (auto-play, pointer anchor, hub messages)
│   │   └── _bridge/chess-bridge.js ← readiness handshake with the hub
│   └── racing/res/       ← original sprite art reused by the car game
└── assets/               ← cover art for the game cards
```

## Run it

```bash
cd web
npm start            # or: node serve.mjs
# → http://0.0.0.0:3000
```

No dependencies to install — it is plain HTML/CSS/JS plus a ~120-line Node static
server. `PORT=8080 npm start` changes the port.

## What happens when you select a game

| Game | How it runs |
|---|---|
| **3D Chess** | Real 3D chess (Photon lighting + chess.js rules) loaded in a sandboxed `<iframe>` from `public/games/chess/shell.html`. Drag pieces, drag the empty area to orbit the board, undo from the top bar. The title menu is skipped automatically so the board is playable immediately. |
| **Chor Police — Car Racing** | Canvas port of the original C++/SFML pseudo-3D racer using the repo's original sprites. ↑/W gas, ↓/S brake, ←→/AD steer, Space fire, P pause, M mute. |
| **Endless Runner** | Canvas 3-lane runner in the spirit of Unity's *Trash Dash* sample. ←→/AD lanes, ↑/W/Space jump, ↓/S slide, P pause. |
| **Gameplay Football** | Native C++/CMake title — cannot run in a browser, so the stage shows the exact build commands and the upstream notes instead of a fake loader. |

Keyboard shortcuts in the hub: `1`–`4` pick a game, `/` search, `Esc` back to the
library. Every game is torn down completely when you switch (rAF loops, key
listeners, audio contexts and canvases are all released).

## Where the original repos live

The upstream sources that were cloned earlier are kept untouched in `../games/`
(chess, car racing, football, Unity EndlessRunnerSampleGame). The hub only reuses
their assets/source; nothing in `games/` was modified.

### Asset & licence notes (important)

* **Chess** — MIT (juliangarnier/3D-Hartwig-chess-set). Two upstream quirks were
  patched in the *copy* under `web/public/games/chess`:
  1. `FirminCSSMatrix.toString()` crashed when a matrix was partially populated
     (`Cannot read properties of undefined (reading 'toFixed')`) — it now skips
     invalid entries.
  2. `setMatrixValue()` returned early on `none`/empty transforms; it now falls
     back to an identity matrix so the board can still be shaded.
  The game logic, rules and rendering are untouched.
* **Car racing** — MIT (vijayphoenix/Car-racing-game). Only the sprite art is
  reused; the physics/renderer is a fresh Canvas implementation of the same
  pseudo-3D road technique.
* **Endless Runner** — the Unity sample ships **without a licence file**; the
  browser version here is original code, the Unity project is included only as
  reference inside `games/EndlessRunnerSampleGame`.
* **Gameplay Football** — Unlicense, kept as source only.
