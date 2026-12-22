// Game rules. Nothing here touches the DOM.
//
// State is { board, tray, score }:
//   board: 81 booleans in row-major order
//   tray:  3 pieces, with null for each one already placed
import { PIECES, PIECES_BY_ID } from './pieces.js';

export const SIZE = 9;
export const BOX = 3;
export const TRAY_SIZE = 3;
export const POINTS_PER_GROUP = 18;

export const indexOf = (row, col) => row * SIZE + col;

// The 27 groups that can clear: 9 rows, 9 columns and 9 boxes.
export const GROUPS = (() => {
  const range = [...Array(SIZE).keys()];
  const rows = range.map((r) => range.map((c) => indexOf(r, c)));
  const cols = range.map((c) => range.map((r) => indexOf(r, c)));
  const boxes = range.map((b) =>
    range.map((i) =>
      indexOf(
        Math.floor(b / BOX) * BOX + Math.floor(i / BOX),
        (b % BOX) * BOX + (i % BOX),
      ),
    ),
  );
  return [...rows, ...cols, ...boxes];
})();

export function dealTray(random = Math.random) {
  return Array.from(
    { length: TRAY_SIZE },
    () => PIECES[Math.floor(random() * PIECES.length)],
  );
}

export function newGame(random = Math.random) {
  return { board: Array(SIZE * SIZE).fill(false), tray: dealTray(random), score: 0 };
}

export function canPlace(board, piece, row, col) {
  return piece.cells.every(([dr, dc]) => {
    const r = row + dr;
    const c = col + dc;
    return r >= 0 && r < SIZE && c >= 0 && c < SIZE && !board[indexOf(r, c)];
  });
}

export function fitsAnywhere(board, piece) {
  for (let r = 0; r <= SIZE - piece.height; r++) {
    for (let c = 0; c <= SIZE - piece.width; c++) {
      if (canPlace(board, piece, r, c)) return true;
    }
  }
  return false;
}

export function isGameOver({ board, tray }) {
  return !tray.some((piece) => piece && fitsAnywhere(board, piece));
}

// Works out a legal placement without changing anything, so the UI can also use
// it to preview clears. All groups are found before any square is removed, which
// lets overlapping rows, columns and boxes clear together.
export function resolvePlacement(board, piece, row, col) {
  const placed = piece.cells.map(([dr, dc]) => indexOf(row + dr, col + dc));
  const next = [...board];
  for (const i of placed) next[i] = true;
  const groups = GROUPS.filter((group) => group.every((i) => next[i]));
  const cleared = [...new Set(groups.flat())];
  for (const i of cleared) next[i] = false;
  return { board: next, placed, cleared, groupCount: groups.length };
}

// One point per square placed, plus 18 per group multiplied by the number of
// groups cleared in the same move.
export function scoreMove(placedCount, groupCount) {
  return placedCount + POINTS_PER_GROUP * groupCount * groupCount;
}

// Returns null if the move is illegal. A new tray is dealt once all three
// pieces have been placed.
export function playPiece(state, slot, row, col, random = Math.random) {
  const piece = state.tray[slot];
  if (!piece || !canPlace(state.board, piece, row, col)) return null;

  const { board, placed, cleared, groupCount } = resolvePlacement(state.board, piece, row, col);
  const points = scoreMove(placed.length, groupCount);
  let tray = state.tray.map((p, i) => (i === slot ? null : p));
  if (tray.every((p) => p === null)) tray = dealTray(random);

  return {
    state: { board, tray, score: state.score + points },
    placed,
    cleared,
    groupCount,
    points,
  };
}

export function serialize({ board, tray, score }) {
  return JSON.stringify({
    board: board.map(Number).join(''),
    tray: tray.map((piece) => piece?.id ?? null),
    score,
  });
}

// Returns null for anything that isn't a valid saved game.
export function deserialize(text) {
  try {
    const { board, tray, score } = JSON.parse(text);
    const valid =
      /^[01]{81}$/.test(board) &&
      Array.isArray(tray) &&
      tray.length === TRAY_SIZE &&
      tray.every((id) => id === null || PIECES_BY_ID.has(id)) &&
      tray.some((id) => id !== null) &&
      Number.isSafeInteger(score) &&
      score >= 0;
    if (!valid) return null;
    return {
      board: [...board].map((ch) => ch === '1'),
      tray: tray.map((id) => (id === null ? null : PIECES_BY_ID.get(id))),
      score,
    };
  } catch {
    return null;
  }
}
