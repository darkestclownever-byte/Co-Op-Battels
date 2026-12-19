# 🎲 Ludo

A complete, playable **Ludo** board game built with pure HTML, CSS and vanilla
JavaScript — no frameworks, no build step, no dependencies.

## Play

Open `index.html` in any modern browser, or serve the folder:

```bash
python3 -m http.server 8000
# → http://localhost:8000
```

## Features

- **Faithful 15×15 board** matching the classic layout: 52-cell track,
  coloured start squares, ★ safe squares, home arrows, 5-cell home lanes and
  the four-triangle centre
- **2–4 players**, each **Human or Bot** (AI with capture / safety / threat
  heuristics)
- Standard rules:
  - roll a **6** to bring a token out
  - **exact roll** needed to reach the centre
  - landing on an opponent captures it (not on ★/start safe cells)
  - **6 / capture / reaching home** = extra roll; **three 6s** = turn forfeited
  - first to bring all **4 tokens home** wins
- Step-by-step token hop animations, glowing move highlights, animated dice,
  game log, keyboard `Space` to roll

## Files

| File         | Purpose                                   |
|--------------|-------------------------------------------|
| `index.html` | Page structure & modals                   |
| `style.css`  | Board, tokens, dice, panel styling        |
| `ludo.js`    | Board data, rules, AI, rendering, flow    |
| `test.js`    | Headless rules/geometry test (`node test.js`) |
| `test-dom.js`| DOM integration test (`npm i jsdom && node test-dom.js`) |

## Board data

- `PATH` — the 52 track cells (clockwise), players start at indices
  `0 (Red) · 13 (Green) · 26 (Yellow) · 39 (Blue)`
- Token progress: `-1` base · `0–50` track · `51–55` home lane · `56` centre
- Safe cells: the 4 starts + 4 stars → absolute indices `0, 8, 13, 21, 26, 34, 39, 47`
