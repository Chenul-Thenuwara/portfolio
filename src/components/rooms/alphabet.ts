import { arc, box, clockwise, ribbon, type Point, type Shape } from "./geometry";

/**
 * Block capitals for the big headings, drawn to match the six rooms.
 * Every letter is 10 high. Pieces of one letter may overlap.
 */
interface Glyph {
  width: number;
  /** Space to keep on the left and right. */
  sides: readonly [number, number];
  pieces: Shape[];
}

const { PI } = Math;
const STROKE = 2.55;

const bar = (left: number, top: number, right: number, bottom: number) =>
  box((left + right) / 2, (top + bottom) / 2, right - left, bottom - top);

function ring(x: number, y: number, rx: number, ry: number, from: number, to: number): Point[] {
  const steps = Math.ceil((Math.abs(to - from) / PI) * 28);
  return [
    ...arc(x, y, [rx, ry], from, to, steps),
    ...arc(x, y, [rx - STROKE, ry - STROKE], to, from, steps),
  ];
}

/** The round part of D, P and R, open on the left where it meets the stem. */
function bowl(x: number, rx: number, height: number, stroke: number): Point[] {
  const ry = height / 2;
  return [
    [1.5, 0],
    ...arc(x, ry, [rx, ry], -PI / 2, PI / 2, 26),
    [1.5, height],
    [1.5, height - stroke],
    ...arc(x, ry, [rx - stroke, ry - stroke], PI / 2, -PI / 2, 26),
    [1.5, stroke],
  ];
}

const stem = bar(0, 0, STROKE, 10);
const roundLeft = ring(4.9, 5, 4.9, 5, PI / 2 - 0.03, 1.5 * PI + 0.03);
const roundRight = ring(4.9, 5, 4.9, 5, -PI / 2 - 0.03, PI / 2 + 0.03);

const S_LINE = [
  ...arc(3.7, 3.06, [2.55, 1.94], -0.42, -1.5 * PI, 32),
  ...arc(3.7, 6.94, [2.55, 1.94], -PI / 2 + 0.14, PI - 0.42, 32),
];

const GLYPHS: Record<string, Glyph> = {
  A: {
    width: 8.8,
    sides: [0.1, 0.1],
    pieces: [
      [[0, 10], [2.95, 0], [5.85, 0], [2.75, 10]],
      [[2.95, 0], [5.85, 0], [8.8, 10], [6.05, 10]],
      bar(2.2, 5.9, 6.6, 8.1),
    ],
  },
  C: { width: 8.7, sides: [0.5, 0.2], pieces: [ring(4.9, 5, 4.9, 5, 0.72, 2 * PI - 0.72)] },
  D: { width: 8.7, sides: [0.8, 0.5], pieces: [stem, bowl(3.8, 4.9, 10, STROKE)] },
  E: {
    width: 6.6,
    sides: [0.8, 0.45],
    pieces: [
      [
        [0, 0], [6.6, 0], [6.6, 2.45], [2.55, 2.45], [2.55, 3.8], [6, 3.8],
        [6, 6.2], [2.55, 6.2], [2.55, 7.55], [6.6, 7.55], [6.6, 10], [0, 10],
      ],
    ],
  },
  F: {
    width: 6.4,
    sides: [0.8, 0.2],
    pieces: [
      [
        [0, 0], [6.4, 0], [6.4, 2.45], [2.55, 2.45], [2.55, 4.1],
        [5.8, 4.1], [5.8, 6.5], [2.55, 6.5], [2.55, 10], [0, 10],
      ],
    ],
  },
  G: {
    width: 9.8,
    sides: [0.5, 0.7],
    pieces: [ring(4.9, 5, 4.9, 5, 0, 2 * PI - 0.72), bar(5.3, 4.2, 9.8, 6.6)],
  },
  H: {
    width: 7.6,
    sides: [0.8, 0.8],
    pieces: [stem, bar(5.05, 0, 7.6, 10), bar(2, 3.75, 5.6, 6.25)],
  },
  I: { width: STROKE, sides: [0.8, 0.8], pieces: [stem] },
  K: {
    width: 8.7,
    sides: [0.8, 0.1],
    pieces: [
      stem,
      [[1.8, 7.1], [1.8, 3.6], [4.9, 0], [8.1, 0]],
      [[2.8, 4.3], [5.2, 3.2], [8.7, 10], [5.6, 10]],
    ],
  },
  L: { width: 6.2, sides: [0.8, 0.15], pieces: [[[0, 0], [2.55, 0], [2.55, 7.5], [6.2, 7.5], [6.2, 10], [0, 10]]] },
  M: {
    width: 10,
    sides: [0.8, 0.8],
    pieces: [
      stem,
      bar(7.45, 0, 10, 10),
      [[0, 0], [2.9, 0], [5, 4.7], [7.1, 0], [10, 0], [6.1, 8.3], [3.9, 8.3]],
    ],
  },
  N: {
    width: 7.7,
    sides: [0.8, 0.8],
    pieces: [stem, bar(5.15, 0, 7.7, 10), [[0, 0], [2.7, 0], [7.7, 10], [5, 10]]],
  },
  O: { width: 9.8, sides: [0.5, 0.5], pieces: [roundLeft, roundRight] },
  P: { width: 7.6, sides: [0.8, 0.2], pieces: [stem, bowl(4, 3.6, 6.5, 2.3)] },
  R: {
    width: 8.3,
    sides: [0.8, 0.2],
    pieces: [stem, bowl(4, 3.6, 6.5, 2.3), [[2.5, 5], [5.4, 5], [8.3, 10], [5.3, 10]]],
  },
  S: { width: 7.4, sides: [0.45, 0.45], pieces: [ribbon(S_LINE, 2.24)] },
  T: { width: 7.8, sides: [0.2, 0.2], pieces: [bar(0, 0, 7.8, 2.5), bar(2.62, 0, 5.18, 10)] },
  U: {
    width: 7.6,
    sides: [0.8, 0.8],
    pieces: [
      [
        [0, 0], [2.55, 0], ...arc(3.8, 6.2, [1.25, 1.25], PI, 0, 18), [5.05, 0],
        [7.6, 0], ...arc(3.8, 6.2, [3.8, 3.8], 0, PI, 34),
      ],
    ],
  },
  V: { width: 9, sides: [0.1, 0.1], pieces: [[[0, 0], [2.9, 0], [4.5, 6.2], [6.1, 0], [9, 0], [5.95, 10], [3.05, 10]]] },
  W: {
    width: 12.8,
    sides: [0.1, 0.1],
    pieces: [
      [
        [0, 0], [2.75, 0], [4, 6], [5.2, 0], [7.6, 0], [8.8, 6], [10.05, 0],
        [12.8, 0], [10.25, 10], [7.6, 10], [6.4, 4.3], [5.2, 10], [2.55, 10],
      ],
    ],
  },
  X: { width: 8.6, sides: [0.1, 0.1], pieces: [[[0, 0], [3.1, 0], [8.6, 10], [5.5, 10]], [[5.5, 0], [8.6, 0], [3.1, 10], [0, 10]]] },
  Y: { width: 8.7, sides: [0.1, 0.1], pieces: [[[0, 0], [2.95, 0], [4.35, 3.3], [5.75, 0], [8.7, 0], [5.63, 6.3], [5.63, 10], [3.07, 10], [3.07, 6.3]]] },
  "0": { width: 9.2, sides: [0.5, 0.5], pieces: [ring(4.6, 5, 4.6, 5, PI / 2 - 0.03, 1.5 * PI + 0.03), ring(4.6, 5, 4.6, 5, -PI / 2 - 0.03, PI / 2 + 0.03)] },
  "4": {
    width: 8.4,
    sides: [0.3, 0.3],
    pieces: [bar(4.5, 0, 7.05, 10), bar(0, 5.7, 8.4, 8), [[4.1, 0], [7.05, 0], [3, 6], [0, 6]]],
  },
};

const GAP = 0.75;
const SPACE = 3.4;

export interface Word {
  /** Width when the letters are 10 high. */
  width: number;
  pieces: Shape[];
}

const cache = new Map<string, Word>();

export function layoutWord(text: string): Word {
  const known = cache.get(text);
  if (known) return known;

  let x = 0;
  let previous: Glyph | null = null;
  const pieces: Shape[] = [];
  for (const letter of text.toUpperCase()) {
    if (letter === " ") {
      x += SPACE;
      previous = null;
      continue;
    }
    const glyph = GLYPHS[letter];
    if (!glyph) throw new Error(`The block alphabet has no "${letter}" yet`);
    if (previous) x += previous.sides[1] + glyph.sides[0] + GAP;
    const left = x;
    for (const piece of glyph.pieces) {
      pieces.push(clockwise(piece.map(([px, py]) => [px + left, py] as const)));
    }
    x += glyph.width;
    previous = glyph;
  }

  const word = { width: x, pieces };
  cache.set(text, word);
  return word;
}
