import type { Rgb } from "../rooms/colour";
import type { Lens } from "../rooms/engine";
import { arc, box, clockwise, disc, lerp, triangles, TURN, type Point, type Shape } from "../rooms/geometry";
import type { Ink, Mesh } from "../rooms/paint";

const { abs, cos, sin, PI } = Math;

export interface Motif {
  points: Shape;
  parts: number[];
}

const motif = (shape: Shape): Motif => {
  const points = clockwise(shape);
  return { points, parts: triangles(points) };
};

/** A shape around its middle, where the distance changes with the angle. */
const round = (steps: number, far: (angle: number) => number) =>
  motif(
    Array.from({ length: steps }, (_, i): Point => {
      const angle = (i / steps) * TURN;
      const r = far(angle);
      return [r * cos(angle), r * sin(angle)];
    }),
  );

const petals = (count: number, deep: number, steps = count * 12) => round(steps, (a) => 1 - deep + deep * abs(cos((a * count) / 2)) ** 0.7);
const star = (count: number, inner: number) => round(count * 2, (a) => (Math.round((a / TURN) * count * 2) % 2 ? inner : 1));

const WING: Shape = [
  [0, -0.18], [0.14, -0.34], [0.2, -0.14], [0.45, -0.42], [1, -0.3], [0.86, 0.12], [0.62, 0.02], [0.42, 0.26], [0.2, 0.14], [0, 0.42],
];

/** Flat little pictures. All of them are about one step large and point up. */
export const MOTIFS = {
  dot: motif(disc(0, 0, 1, 14)),
  round: motif(disc(0, 0, 1, 28)),
  heart: motif(
    Array.from({ length: 34 }, (_, i): Point => {
      const a = (i / 34) * TURN;
      return [sin(a) ** 3, -(13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a)) / 16];
    }),
  ),
  star: motif(star(5, 0.45).points.map(([x, y]) => [y, -x])),
  spark: star(4, 0.22),
  flake: star(6, 0.34),
  clover: petals(3, 0.72),
  lucky: petals(4, 0.72),
  flower: petals(5, 0.5),
  daisy: petals(9, 0.45, 72),
  leaf: motif([[0, -1], ...arc(-0.35, 0, [0.95, 1], -1.0, 1.0, 6).slice(1, -1), [0, 0.8], [0.02, 1.25], [-0.04, 1.25], [-0.06, 0.8], ...arc(0.35, 0, [0.95, 1], PI - 1.0, PI + 1.0, 6).slice(1, -1)]),
  gourd: petals(8, 0.13, 64),
  petal: motif(arc(0, 0, [0.5, 1], 0, TURN * 0.92, 11)),
  square: motif(box(0, 0, 1.7, 1.7)),
  strip: motif(box(0, 0, 2, 0.8)),
  flag: motif([[-0.9, -0.8], [0.9, -0.8], [0, 1.1]]),
  lozenge: motif([[0, -1.15], [0.8, 0], [0, 1.15], [-0.8, 0]]),
  /** Cut paper with a wavy edge. */
  paper: motif([[-1, -0.9], [1, -0.9], ...[0.67, 0, -0.67].flatMap((x) => arc(x, 0.6, 0.33, 0, PI, 4))]),
  flame: motif([[0, -1.5], [0.3, -0.75], ...arc(0, 0, 0.55, -0.35, PI + 0.35, 9), [-0.3, -0.75]]),
  egg: motif(Array.from({ length: 26 }, (_, i): Point => {
    const a = (i / 26) * TURN;
    return [0.74 * cos(a) * (1 + 0.16 * sin(a)), sin(a)];
  })),
  bat: motif([...WING, ...[...WING].reverse().slice(1, -1).map(([x, y]): Point => [-x, y])]),
} as const;

export type MotifName = keyof typeof MOTIFS;

/** Leaves out the points between two others that are nearly on the line between them. */
function simpler(points: readonly Point[], off: number): Point[] {
  const [a, b] = [points[0], points[points.length - 1]];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const long = Math.hypot(dx, dy);
  let [far, most] = [0, off];
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = [points[i][0] - a[0], points[i][1] - a[1]];
    const d = long ? abs(x * dy - y * dx) / long : Math.hypot(x, y);
    if (d > most) [far, most] = [i, d];
  }
  return far ? [...simpler(points.slice(0, far + 1), off).slice(0, -1), ...simpler(points.slice(far), off)] : [a, b];
}

/** How large a motif is at most on the screen, in pixels, and how far its edge may be off then. Never as much as a fifth of a pixel. */
const SIZES = [[1.2, 0.12], [2.5, 0.06], [6, 0.03], [14, 0.012]] as const;
const small = new Map<MotifName, Motif[]>();

/** The motif with as many corners as somebody can see at this size. */
function shapeFor(name: MotifName, pixels: number): Motif {
  const whole = MOTIFS[name];
  const i = SIZES.findIndex(([most]) => pixels < most);
  if (i < 0) return whole;
  let looks = small.get(name);
  if (!looks) small.set(name, (looks = []));
  if (!looks[i]) {
    const points = simpler([...whole.points, whole.points[0]], SIZES[i][1]).slice(0, -1);
    const parts = points.length > 2 ? triangles(points) : [];
    looks[i] = parts.length === (points.length - 2) * 3 && parts.length ? { points, parts } : whole;
  }
  return looks[i];
}

/** The part of the picture that anybody can see, in pixels. */
export const frame = { left: 0, top: 0, right: 0, bottom: 0 };

const isSeen = ([x, y]: Point, r: number) => x > frame.left - r && x < frame.right + r && y > frame.top - r && y < frame.bottom + r;

/** Draws a motif at a place on the plan. `thin` below 1 makes it narrow, like something that turns over in the air. */
export function put(mesh: Mesh, lens: Lens, name: MotifName, [x, y]: Point, z: number, size: number, angle: number, colour: Rgb, ink: Ink = {}, thin = 1) {
  const pixels = size * lens.scale(z);
  if (pixels < 0.4 || !isSeen(lens.toScreen([x, y], z), pixels * 1.5)) return;
  const { points, parts } = shapeFor(name, pixels);
  const [c, s] = [cos(angle) * size, sin(angle) * size];
  for (const [px, py] of points) mesh.see(lens, [x + px * thin * c - py * s, y + px * thin * s + py * c], z);
  mesh.fill(colour, { ...ink, parts });
}

/** A line with a width, from one height to another. */
export function line(mesh: Mesh, lens: Lens, a: Point, from: number, b: Point, to: number, width: number, colour: Rgb, ink: Ink = {}) {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const [x, y] = [(-(b[1] - a[1]) / d) * width * 0.5, ((b[0] - a[0]) / d) * width * 0.5];
  mesh.see(lens, [a[0] + x, a[1] + y], from);
  mesh.see(lens, [b[0] + x, b[1] + y], to);
  mesh.see(lens, [b[0] - x, b[1] - y], to);
  mesh.see(lens, [a[0] - x, a[1] - y], from);
  mesh.fill(colour, ink);
}

/** A pool of light. */
export function glow(mesh: Mesh, lens: Lens, at: Point, z: number, radius: number, colour: Rgb, strength: number) {
  const [spot, r] = [lens.toScreen(at, z), radius * lens.scale(z)];
  if (strength > 0.01 && isSeen(spot, r)) mesh.glow(box(...spot, r * 2, r * 2), spot, r, colour, strength);
}

/** A ball with a bright side towards the lamp. */
export function ball(mesh: Mesh, lens: Lens, at: Point, z: number, radius: number, lamp: Point, bright: Rgb, dark: Rgb) {
  const [x, y] = lens.toScreen(at, z);
  const r = radius * lens.scale(z);
  if (r < 0.7) return;
  const d = Math.hypot(lamp[0] - at[0], lamp[1] - at[1]) + radius * 2;
  const [dx, dy] = [(lamp[0] - at[0]) / d, (lamp[1] - at[1]) / d];
  const ring = (t: number) => disc(x + dx * r * 0.45 * (1 - t), y + dy * r * 0.45 * (1 - t), r * lerp(0.1, 1, t), 28);
  const between: Rgb = [lerp(dark[0], bright[0], 0.75), lerp(dark[1], bright[1], 0.75), lerp(dark[2], bright[2], 0.75)];
  mesh.shape(ring(1), dark);
  mesh.blend(ring(1), ring(0.55), dark, between);
  mesh.blend(ring(0.55), ring(0), between, bright);
  mesh.shape(ring(0), bright);
}

/** Numbers that look random but are the same every time. */
export function dice(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
