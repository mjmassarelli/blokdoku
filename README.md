# Blokdoku

A browser puzzle game that crosses sudoku with Tetris-style blocks.

## Play

Requires Node.js 20 or later. There is nothing to install.

```sh
npm start
```

Then open <http://localhost:3000>. Set `PORT` to use a different port.

## Rules

- You get three pieces, each drawn at random from a fixed pool. Drag them onto
  the 9×9 board in any order; three more arrive once all three are placed.
- Filling a row, a column or a 3×3 box clears it. One move can clear several.
- Pieces can't be rotated. The game ends when none of the remaining pieces fit.
- You score 1 point per square placed. Clearing `n` groups in one move adds
  `18 × n × n`.

You can also play by keyboard: `1`–`3` picks a piece, the arrow keys move it,
`Enter` places it and `Esc` puts it back. The current game and best score are
saved in the browser.

## Code

| File | Purpose |
| --- | --- |
| `public/pieces.js` | The piece pool; add or remove shapes here |
| `public/game.js` | Rules and scoring, with no DOM code |
| `public/main.js` | Rendering and drag, touch and keyboard input |
| `server.js` | Static server for local development |
| `test/` | Rule tests, run with `npm test` |

There is no build step, so `public/` can be deployed to any static host.
