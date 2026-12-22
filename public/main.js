// Rendering and input. The rules live in game.js.
import {
  SIZE, BOX, canPlace, deserialize, fitsAnywhere, isGameOver, newGame,
  playPiece, resolvePlacement, serialize,
} from './game.js';

const SAVE_KEY = 'blokdoku.game';
const BEST_KEY = 'blokdoku.best';

const $ = (id) => document.getElementById(id);
const boardEl = $('board');
const trayEl = $('tray');
const statusEl = $('status');
const dialog = $('game-over');

// Storage can be blocked by browser settings; the game still works without it.
const storage = {
  get(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(key, value); } catch { /* not saved */ }
  },
};

let state = deserialize(storage.get(SAVE_KEY)) ?? newGame();
let best = Math.max(Number(storage.get(BEST_KEY)) || 0, state.score);
let drag = null; // { slot, piece, pointerId, el, grabX, grabY, target }
let cursor = null; // keyboard placement: { slot, row, col }

const cells = Array.from({ length: SIZE * SIZE }, (_, i) => {
  const row = Math.floor(i / SIZE);
  const col = i % SIZE;
  const el = document.createElement('div');
  el.className = 'cell';
  el.classList.toggle('alt', (Math.floor(row / BOX) + Math.floor(col / BOX)) % 2 === 1);
  el.classList.toggle('box-right', col % BOX === BOX - 1 && col < SIZE - 1);
  el.classList.toggle('box-bottom', row % BOX === BOX - 1 && row < SIZE - 1);
  el.addEventListener('animationend', () => el.classList.remove('clearing'));
  boardEl.append(el);
  return el;
});

const slots = state.tray.map((_, slot) => {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'slot';
  el.addEventListener('pointerdown', (event) => startDrag(event, slot));
  // detail is 0 when a click comes from the keyboard or assistive technology.
  el.addEventListener('click', (event) => {
    if (event.detail === 0) selectSlot(slot);
  });
  trayEl.append(el);
  return el;
});

function pieceElement(piece) {
  const el = document.createElement('div');
  el.className = 'piece';
  for (const [r, c] of piece.cells) {
    const square = document.createElement('span');
    square.style.gridArea = `${r + 1} / ${c + 1}`;
    el.append(square);
  }
  return el;
}

function render() {
  $('score').textContent = state.score;
  $('best').textContent = best;
  cells.forEach((el, i) => el.classList.toggle('filled', state.board[i]));
  boardEl.setAttribute(
    'aria-label',
    `9 by 9 board, ${state.board.filter(Boolean).length} squares filled`,
  );
  slots.forEach((el, slot) => {
    const piece = state.tray[slot];
    el.disabled = !piece;
    el.replaceChildren(...(piece ? [pieceElement(piece)] : []));
    el.classList.toggle('stuck', Boolean(piece) && !fitsAnywhere(state.board, piece));
    el.setAttribute(
      'aria-label',
      piece
        ? `Piece ${slot + 1}: ${piece.id.split('-')[0]}, ${piece.cells.length} squares`
        : `Piece ${slot + 1}: placed`,
    );
  });
  renderPreview();
}

function renderPreview() {
  for (const el of cells) el.classList.remove('preview', 'will-clear', 'invalid');
  slots.forEach((el, slot) => {
    el.classList.toggle('selected', cursor?.slot === slot);
    el.classList.toggle('dragging', drag?.slot === slot);
  });

  const target = drag ? drag.target : cursor;
  if (!target) return;
  const piece = state.tray[drag ? drag.slot : cursor.slot];
  const { row, col } = target;
  if (canPlace(state.board, piece, row, col)) {
    const { placed, cleared } = resolvePlacement(state.board, piece, row, col);
    for (const i of placed) cells[i].classList.add('preview');
    for (const i of cleared) cells[i].classList.add('will-clear');
  } else {
    for (const [r, c] of piece.cells) {
      cells[(row + r) * SIZE + col + c].classList.add('invalid');
    }
  }
}

function place(slot, row, col) {
  const move = playPiece(state, slot, row, col);
  if (!move) return false;
  state = move.state;
  cursor = null;
  best = Math.max(best, state.score);
  storage.set(SAVE_KEY, serialize(state));
  storage.set(BEST_KEY, String(best));
  render();
  for (const i of move.cleared) cells[i].classList.add('clearing');
  statusEl.textContent =
    move.groupCount > 1 ? `${move.groupCount} groups at once! +${move.points}`
    : move.groupCount === 1 ? `Cleared! +${move.points}`
    : `+${move.points}`;
  checkGameOver();
  return true;
}

function checkGameOver() {
  if (!isGameOver(state)) return;
  $('final-score').textContent = `Score ${state.score} · Best ${best}`;
  dialog.showModal();
}

function restart() {
  endDrag();
  cursor = null;
  state = newGame();
  storage.set(SAVE_KEY, serialize(state));
  statusEl.textContent = '';
  render();
}

// --- Dragging (mouse, touch and pen) ---

function startDrag(event, slot) {
  const piece = state.tray[slot];
  if (!piece || drag || event.button !== 0) return;
  cursor = null;

  // Keep the grabbed point under the pointer as the piece grows to board size.
  // On touch, lift the piece clear of the finger so it stays visible.
  const from = slots[slot].firstElementChild.getBoundingClientRect();
  const cell = boardEl.getBoundingClientRect().width / SIZE;
  const fraction = (value) => Math.min(1, Math.max(0, value));
  const isTouch = event.pointerType === 'touch';
  const el = pieceElement(piece);
  el.classList.add('floating');
  document.body.append(el);
  drag = {
    slot,
    piece,
    pointerId: event.pointerId,
    el,
    grabX: fraction((event.clientX - from.left) / from.width) * piece.width * cell,
    grabY: isTouch
      ? (piece.height + 1) * cell
      : fraction((event.clientY - from.top) / from.height) * piece.height * cell,
    target: null,
  };
  moveDrag(event);
}

function moveDrag(event) {
  if (event.pointerId !== drag?.pointerId) return;
  const { piece, el, grabX, grabY } = drag;
  const x = event.clientX - grabX;
  const y = event.clientY - grabY;
  el.style.transform = `translate(${x}px, ${y}px)`;

  const rect = boardEl.getBoundingClientRect();
  const cell = rect.width / SIZE;
  const row = Math.round((y - rect.top) / cell);
  const col = Math.round((x - rect.left) / cell);
  const onBoard =
    row >= 0 && col >= 0 && row + piece.height <= SIZE && col + piece.width <= SIZE;
  drag.target = onBoard ? { row, col } : null;
  renderPreview();
}

function endDrag() {
  drag?.el.remove();
  drag = null;
}

window.addEventListener('pointermove', moveDrag);
window.addEventListener('pointerup', (event) => {
  if (event.pointerId !== drag?.pointerId) return;
  moveDrag(event);
  const { slot, target } = drag;
  endDrag();
  if (!target || !place(slot, target.row, target.col)) renderPreview();
});
window.addEventListener('pointercancel', (event) => {
  if (event.pointerId !== drag?.pointerId) return;
  endDrag();
  renderPreview();
});

// --- Keyboard ---

function selectSlot(slot) {
  const piece = state.tray[slot];
  if (!piece || drag) return;
  cursor = {
    slot,
    row: Math.floor((SIZE - piece.height) / 2),
    col: Math.floor((SIZE - piece.width) / 2),
  };
  announceCursor();
  renderPreview();
}

function announceCursor() {
  const { slot, row, col } = cursor;
  const fits = canPlace(state.board, state.tray[slot], row, col);
  statusEl.textContent = `Row ${row + 1}, column ${col + 1}${fits ? '' : ' (blocked)'}`;
}

const ARROWS = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

window.addEventListener('keydown', (event) => {
  if (dialog.open || drag || event.ctrlKey || event.metaKey || event.altKey) return;
  if (['1', '2', '3'].includes(event.key)) {
    selectSlot(Number(event.key) - 1);
    return;
  }
  if (!cursor) return;

  if (ARROWS[event.key]) {
    const [dr, dc] = ARROWS[event.key];
    const piece = state.tray[cursor.slot];
    cursor.row = Math.min(SIZE - piece.height, Math.max(0, cursor.row + dr));
    cursor.col = Math.min(SIZE - piece.width, Math.max(0, cursor.col + dc));
    announceCursor();
    renderPreview();
  } else if (event.key === 'Enter') {
    // Leave Enter alone on controls outside the tray, such as New game.
    const control = event.target.closest?.('button, summary');
    if (control && !trayEl.contains(control)) return;
    if (!event.repeat) place(cursor.slot, cursor.row, cursor.col);
  } else if (event.key === 'Escape') {
    cursor = null;
    statusEl.textContent = '';
    renderPreview();
  } else {
    return;
  }
  event.preventDefault();
});

// --- Controls ---

$('new-game').addEventListener('click', () => {
  if (state.score === 0 || confirm('Abandon this game and start a new one?')) restart();
});
$('play-again').addEventListener('click', () => dialog.close());
// Also fires when the dialog is dismissed with Escape.
dialog.addEventListener('close', restart);

storage.set(SAVE_KEY, serialize(state));
render();
checkGameOver();
