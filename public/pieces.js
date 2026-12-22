// The pool that pieces are drawn from. Players can't rotate pieces, so every
// distinct rotation of each base shape is its own entry in the pool.
// To add a shape, draw it here: '#' is a filled square.
const BASE_SHAPES = {
  dot: ['#'],
  line2: ['##'],
  line3: ['###'],
  line4: ['####'],
  line5: ['#####'],
  diagonal2: ['#.', '.#'],
  diagonal3: ['#..', '.#.', '..#'],
  corner3: ['#.', '##'],
  corner5: ['#..', '#..', '###'],
  square: ['##', '##'],
  L: ['#.', '#.', '##'],
  J: ['.#', '.#', '##'],
  S: ['.##', '##.'],
  Z: ['##.', '.##'],
  T: ['###', '.#.'],
  longT: ['###', '.#.', '.#.'],
  U: ['#.#', '###'],
  plus: ['.#.', '###', '.#.'],
};

const rotate = (rows) =>
  [...rows[0]].map((_, c) => rows.map((row) => row[c]).reverse().join(''));

function toPiece(id, rows) {
  const cells = [];
  rows.forEach((row, r) =>
    [...row].forEach((ch, c) => {
      if (ch === '#') cells.push([r, c]);
    }),
  );
  return { id, cells, height: rows.length, width: rows[0].length };
}

function buildPool() {
  const pool = [];
  for (const [name, base] of Object.entries(BASE_SHAPES)) {
    const seen = new Set();
    let rows = base;
    for (let turn = 0; turn < 4; turn++) {
      const key = rows.join('/');
      if (!seen.has(key)) {
        seen.add(key);
        pool.push(toPiece(`${name}-${turn * 90}`, rows));
      }
      rows = rotate(rows);
    }
  }
  return pool;
}

export const PIECES = buildPool();
export const PIECES_BY_ID = new Map(PIECES.map((piece) => [piece.id, piece]));
