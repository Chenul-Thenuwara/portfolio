/** A place on the floor plan. x runs right, y runs down. */
export type Point = readonly [x: number, y: number];
export type Shape = readonly Point[];

const { cos, sin, sqrt, PI } = Math;

export const TURN = 2 * PI;

/** Points along an ellipse, or along a circle when only one radius is given. */
export function arc(
  x: number,
  y: number,
  radius: number | readonly [rx: number, ry: number],
  from: number,
  to: number,
  steps: number,
): Point[] {
  const [rx, ry] = typeof radius === "number" ? [radius, radius] : radius;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = from + ((to - from) * i) / steps;
    return [x + rx * cos(angle), y + ry * sin(angle)] as const;
  });
}

/** Larger discs get more corners, so all of them look round. */
export function disc(x: number, y: number, radius: number, sides = Math.round(50 * sqrt(radius))): Point[] {
  return arc(x, y, radius, 0, TURN * (1 - 1 / sides), sides - 1);
}

/** A rectangle around its centre, turned by `angle`. */
export function box(x: number, y: number, w: number, d: number, angle = 0): Point[] {
  const c = cos(angle);
  const s = sin(angle);
  const corners = [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2],
  ];
  return corners.map(([i, j]) => [x + i * c - j * s, y + i * s + j * c] as const);
}

export function roundedBox(x: number, y: number, w: number, d: number, radius: number): Point[] {
  if (radius <= 0) return box(x, y, w, d);
  const r = Math.min(radius, w / 2, d / 2);
  const left = x - w / 2 + r;
  const right = x + w / 2 - r;
  const top = y - d / 2 + r;
  const bottom = y + d / 2 - r;
  return [
    ...arc(right, top, r, -PI / 2, 0, 8),
    ...arc(right, bottom, r, 0, PI / 2, 8),
    ...arc(left, bottom, r, PI / 2, PI, 8),
    ...arc(left, top, r, PI, 1.5 * PI, 8),
  ];
}

/**
 * The same clockwise shape without its sharp corners. `size` is how far a round corner goes along both sides, `dent` the
 * same for corners that point inwards. `steps` are for a right angle. `from` says which old corner each new one comes from.
 */
export function rounded(shape: Shape, size: number, steps: number, dent = size): { shape: Point[]; from: number[] } {
  const n = shape.length;
  const sharp = shape.map((point, i) => {
    const a = normal(shape[(i + n - 1) % n], point);
    const b = normal(point, shape[(i + 1) % n]);
    return a[0] * b[0] + a[1] * b[1] < 0.8;
  });
  /** Goes along the shape from a sharp corner, but never further than half of the way to the next one. */
  const walk = (start: number, step: 1 | -1) => {
    const passed: number[] = [];
    let way = 0;
    let i = start;
    do {
      const next = (i + step + n) % n;
      way += distance(shape[i], shape[next]);
      i = next;
    } while (!sharp[i]);
    const isDent = bend(shape[(start + n - 1) % n], shape[start], shape[(start + 1) % n]) < 0;
    let left = Math.min(isDent ? dent : size, way * 0.45);
    for (i = start; ; ) {
      const next = (i + step + n) % n;
      const d = distance(shape[i], shape[next]);
      if (d >= left) {
        const t = left / d;
        return { at: [lerp(shape[i][0], shape[next][0], t), lerp(shape[i][1], shape[next][1], t)] as Point, passed };
      }
      left -= d;
      passed.push(next);
      i = next;
    }
  };
  const ends = sharp.map((is, i) => (is ? [walk(i, -1), walk(i, 1)] : null));
  const gone = new Set(ends.flatMap((end) => end?.flatMap(({ passed }) => passed) ?? []));
  const found: Point[] = [];
  const from: number[] = [];
  shape.forEach((corner, i) => {
    const end = ends[i];
    if (!end) {
      if (gone.has(i)) return;
      found.push(corner);
      from.push(i);
      return;
    }
    const [{ at: a }, { at: b }] = end;
    // Every step turns by the same angle, so even a very sharp corner has a round tip.
    const [m1, m2] = [normal(a, corner), normal(corner, b)];
    const turn = Math.acos(clamp(m1[0] * m2[0] + m1[1] * m2[1], -1, 1));
    const count = Math.max(steps, Math.ceil((turn / (PI / 2)) * steps));
    for (let step = 0; step <= count; step++) {
      const angle = (turn * step) / count;
      const t = sin(angle) / (sin(angle) + sin(turn - angle) || 1);
      const [k, l, m] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
      found.push([a[0] * k + corner[0] * l + b[0] * m, a[1] * k + corner[1] * l + b[1] * m]);
      from.push(i);
    }
  });
  return { shape: found, from };
}

export function area(shape: Shape): number {
  let sum = 0;
  let a = shape[shape.length - 1];
  for (const b of shape) {
    sum += a[0] * b[1] - b[0] * a[1];
    a = b;
  }
  return sum / 2;
}

/** Every shape goes round the same way, so `normal` always points outwards. */
export function clockwise(shape: Shape): Shape {
  return area(shape) < 0 ? [...shape].reverse() : shape;
}

export function normal(a: Point, b: Point): Point {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = sqrt(dx * dx + dy * dy) || 1;
  return [dy / length, -dx / length];
}

/** The same outline moved inwards, for the inside of a wall. */
export function inset(shape: Shape, by: number): Point[] {
  return shape.map((point, i) => {
    const before = shape[(i - 1 + shape.length) % shape.length];
    const after = shape[(i + 1) % shape.length];
    const m = normal(before, point);
    const n = normal(point, after);
    const k = by / (1 + m[0] * n[0] + m[1] * n[1]);
    return [point[0] - (m[0] + n[0]) * k, point[1] - (m[1] + n[1]) * k] as const;
  });
}

/** A line with a thickness, as one outline. */
export function ribbon(line: Shape, width: number): Point[] {
  const left: Point[] = [];
  const right: Point[] = [];
  line.forEach((point, i) => {
    const n = normal(line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]);
    left.push([point[0] + (n[0] * width) / 2, point[1] + (n[1] * width) / 2]);
    right.unshift([point[0] - (n[0] * width) / 2, point[1] - (n[1] * width) / 2]);
  });
  return [...left, ...right];
}

/** Above zero when the way from a over b to c turns right. */
const bend = (a: Point, b: Point, c: Point) => (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);

/** The triangles that make up a clockwise shape, with or without dents, as three corner numbers each. */
export function triangles(shape: Shape): number[] {
  const left = shape.map((_, i) => i);
  const found: number[] = [];
  let i = 0;
  let missed = 0;
  // Cuts off one corner after the other, as long as no other corner is inside the piece.
  while (left.length > 3 && missed < left.length) {
    const next = (i + 1) % left.length;
    const three = [left[i % left.length], left[next], left[(i + 2) % left.length]];
    const [a, b, c] = three.map((corner) => shape[corner]);
    const flat = Math.abs(bend(a, b, c)) < 1e-9;
    const free =
      bend(a, b, c) > 0 &&
      !left.some((n) => {
        const p = shape[n];
        return !three.includes(n) && bend(a, b, p) >= 0 && bend(b, c, p) >= 0 && bend(c, a, p) >= 0;
      });
    if (flat || free) {
      if (!flat) found.push(...three);
      left.splice(next, 1);
      missed = 0;
      i %= left.length;
    } else {
      missed++;
      i = next;
    }
  }
  return [...found, ...left.slice(0, 3)];
}

export interface Bounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const bounds = new WeakMap<Shape, Bounds>();

/** The rectangle around a shape that never changes. */
export function limitsOf(shape: Shape): Bounds {
  let box = bounds.get(shape);
  if (!box) {
    box = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
    for (const [x, y] of shape) {
      box.left = Math.min(box.left, x);
      box.right = Math.max(box.right, x);
      box.top = Math.min(box.top, y);
      box.bottom = Math.max(box.bottom, y);
    }
    bounds.set(shape, box);
  }
  return box;
}

export function contains(shape: Shape, [x, y]: Point): boolean {
  let inside = false;
  shape.forEach((a, i) => {
    const b = shape[(i + 1) % shape.length];
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) {
      inside = !inside;
    }
  });
  return inside;
}

/** How far along a→b the line p→q crosses it, from 0 to 1. Zero means it doesn't. */
export function crossing(a: Point, b: Point, p: Point, q: Point): number {
  const x = b[0] - a[0];
  const y = b[1] - a[1];
  const z = q[0] - p[0];
  const w = q[1] - p[1];
  const d = x * w - y * z;
  if (Math.abs(d) < 1e-9) return 0;
  const t = ((p[0] - a[0]) * w - (p[1] - a[1]) * z) / d;
  const u = ((p[0] - a[0]) * y - (p[1] - a[1]) * x) / d;
  return t > 0 && t < 1 && u > 0 && u < 1 ? t : 0;
}

export function centre(shape: Shape): Point {
  let x = 0;
  let y = 0;
  for (const point of shape) {
    x += point[0];
    y += point[1];
  }
  return [x / shape.length, y / shape.length];
}

export function distance(a: Point, b: Point): number {
  const x = a[0] - b[0];
  const y = a[1] - b[1];
  return sqrt(x * x + y * y);
}

export const clamp = (value: number, low = 0, high = 1) => Math.max(low, Math.min(high, value));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Slow at both ends, quick in the middle. */
export function smooth(t: number): number {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
}
