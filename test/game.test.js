import test from 'node:test';
import assert from 'node:assert/strict';
import { PIECES, PIECES_BY_ID } from '../public/pieces.js';
import {
  GROUPS, canPlace, deserialize, fitsAnywhere, indexOf, isGameOver, newGame,
  playPiece, resolvePlacement, serialize,
} from '../public/game.js';

const piece = (id) => PIECES_BY_ID.get(id);
const boardWith = (indices) => {
  const board = Array(81).fill(false);
  for (const i of indices) board[i] = true;
  return board;
};
const dot = piece('dot-0');

test('pool has unique shapes with normalized cells', () => {
  const shapes = PIECES.map((p) => JSON.stringify(p.cells));
  assert.equal(new Set(shapes).size, PIECES.length);
  assert.equal(PIECES.filter((p) => p.id.startsWith('L-')).length, 4);
  assert.equal(PIECES.filter((p) => p.id.startsWith('square-')).length, 1);
  for (const p of PIECES) {
    assert.equal(Math.max(...p.cells.map(([r]) => r)) + 1, p.height);
    assert.equal(Math.max(...p.cells.map(([, c]) => c)) + 1, p.width);
  }
});

test('there are 27 groups and each square is in three of them', () => {
  assert.equal(GROUPS.length, 27);
  for (let i = 0; i < 81; i++) {
    assert.equal(GROUPS.filter((g) => g.includes(i)).length, 3);
  }
});

test('pieces must stay on the board and off filled squares', () => {
  const line = piece('line3-0');
  assert.ok(canPlace(boardWith([]), line, 0, 6));
  assert.ok(!canPlace(boardWith([]), line, 0, 7));
  assert.ok(!canPlace(boardWith([]), line, -1, 0));
  assert.ok(!canPlace(boardWith([1]), line, 0, 0));
});

test('every row, column and box clears when completed', () => {
  for (const group of GROUPS) {
    const last = group[4];
    const board = boardWith(group.filter((i) => i !== last));
    const result = resolvePlacement(board, dot, Math.floor(last / 9), last % 9);
    assert.equal(result.groupCount, 1);
    assert.ok(result.board.every((filled) => !filled));
  }
});

test('overlapping groups clear together and other squares stay', () => {
  const row = GROUPS[0];
  const col = GROUPS[9];
  const board = boardWith([...row, ...col, indexOf(8, 8)]);
  board[0] = false;
  const move = playPiece({ board, tray: [dot, dot, dot], score: 5 }, 0, 0, 0);
  assert.equal(move.groupCount, 2);
  assert.equal(move.cleared.length, 17);
  assert.equal(move.points, 1 + 18 * 4);
  assert.equal(move.state.score, 78);
  assert.deepEqual(move.state.board, boardWith([indexOf(8, 8)]));
});

test('illegal moves are rejected and state is not mutated', () => {
  const state = { board: boardWith([0]), tray: [dot, null, dot], score: 0 };
  const before = structuredClone(state);
  assert.equal(playPiece(state, 0, 0, 0), null);
  assert.equal(playPiece(state, 1, 5, 5), null);
  assert.ok(playPiece(state, 0, 5, 5));
  assert.deepEqual(state, before);
});

test('a new tray is dealt only after all three pieces are placed', () => {
  let state = { board: boardWith([]), tray: [dot, dot, dot], score: 0 };
  state = playPiece(state, 1, 0, 0).state;
  assert.deepEqual(state.tray, [dot, null, dot]);
  state = playPiece(state, 0, 0, 1).state;
  state = playPiece(state, 2, 0, 2).state;
  assert.ok(state.tray.every(Boolean));
});

test('game ends when no remaining piece fits', () => {
  const checkerboard = Array.from({ length: 81 }, (_, i) => i % 2 === 0);
  const square = piece('square-0');
  assert.ok(!fitsAnywhere(checkerboard, square));
  assert.ok(isGameOver({ board: checkerboard, tray: [square, null, null] }));
  assert.ok(!isGameOver({ board: checkerboard, tray: [square, dot, null] }));
});

test('saved games round-trip and bad saves are rejected', () => {
  const state = playPiece(newGame(), 0, 3, 3).state;
  assert.deepEqual(deserialize(serialize(state)), state);
  const good = JSON.parse(serialize(state));
  for (const bad of [
    null, '', '{', '{}',
    JSON.stringify({ ...good, board: '01' }),
    JSON.stringify({ ...good, tray: ['nope', null, null] }),
    JSON.stringify({ ...good, tray: [null, null, null] }),
    JSON.stringify({ ...good, score: 'x' }),
  ]) {
    assert.equal(deserialize(bad), null);
  }
});
