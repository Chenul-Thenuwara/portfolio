import type { Rgb } from "../rooms/colour";
import type { Area, Person } from "../rooms/crowd";
import type { Lens } from "../rooms/engine";
import { clamp, distance, lerp, TURN, type Point } from "../rooms/geometry";
import type { Solid } from "../rooms/letters";
import { Mesh, type Ink } from "../rooms/paint";
import { glow, MOTIFS, put, type MotifName } from "./motifs";

/** What is drawn when: shadows, flat on the ground, standing on it, light on the ground, in the air, and light in the air. */
export const LAYERS = ["shadows", "flat", "near", "warm", "air", "sparks"] as const;
export type Layer = (typeof LAYERS)[number];

/** Everything needed to draw one layer. Places are on the plan with all six letters. */
export interface Pen {
  mesh: Mesh;
  lens: Lens;
  lamp: Point;
  lampHeight: number;
  time: number;
  night: number;
  /** 0 when everything is sunk into the ground, 1 when it stands. */
  up: number;
  view: Area;
  /** Little is left of things that pass behind text. */
  dim: (at: Point, z?: number) => number;
  /** 0 behind text, and 1 a little away from it. For things that slip under the text. */
  clear: (at: Point, z?: number) => number;
}

/** What happened since the last picture. */
export interface World {
  dt: number;
  time: number;
  lamp: Point;
  /** How fast the lamp moves, in steps per second. */
  wind: Point;
  people: readonly Person[];
  /** All six letters stand. */
  whole: boolean;
}

/** Something solid on the ground. People walk around it. */
export interface Prop {
  solids: readonly Solid[];
  at: Point;
  turn?: number;
  radius: number;
  /** High enough to cover people behind it. */
  tall?: boolean;
}

/** The ground as a game sees it. */
export interface Ground {
  readonly bits: Bits;
  readonly litter: Litter;
  readonly view: Area;
  /** Up to `count` places with this much room around them. They stay free for whoever asked. */
  places: (count: number, radius: number, near?: Point) => Point[];
  /** The same, but not on the letters, where a click opens a project. */
  openPlaces: (count: number, radius: number) => Point[];
  /** Neither text nor a letter is there. */
  isOpen: (at: Point) => boolean;
  /** Moves a point out of walls and other things. */
  keep: (at: Point, radius: number) => Point;
  isFree: (at: Point, radius: number) => boolean;
  /** Inside a letter, or right next to one. */
  isAtLetter: (at: Point) => boolean;
  /** Something that stands on the ground is different now. */
  changed: () => void;
}

/** One thing to play with. Every festival has its own. */
export abstract class Game {
  constructor(readonly ground: Ground) {}
  props(): readonly Prop[] {
    return [];
  }
  step?(world: World): void;
  /** True when the click was for the game, so nobody gets a fright. Seen from above, high things are not where their shadow is. */
  click?(at: Point, world: World, atHeight: (z: number) => Point): boolean;
  draw?(layer: Layer, pen: Pen): void;
  /** Turns of the six letters, for the one day when they don't stand straight. */
  readonly turns?: readonly number[];
  /** The visitor points at one of the letters, or at none of them. */
  point?(letter: number): void;
}

export const between = (low: number, high: number) => lerp(low, high, Math.random());
export const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
export const ease = (from: number, to: number, speed: number, dt: number) => lerp(from, to, 1 - Math.exp(-speed * dt));
export const angleTo = (from: Point, to: Point) => Math.atan2(to[1] - from[1], to[0] - from[0]);
export const at = ([x, y]: Point, angle: number, far: number): Point => [x + Math.cos(angle) * far, y + Math.sin(angle) * far];

/** Goes from one place towards another, but not faster than this. */
export function walk(from: Point, to: Point, step: number): Point {
  const d = distance(from, to);
  return d <= step ? to : [lerp(from[0], to[0], step / d), lerp(from[1], to[1], step / d)];
}

/** The shorter way round to another angle. */
export const turnTo = (from: number, to: number, t: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * t;

const SHADOW: Rgb = [0, 255, 0];
const softly = (): Ink => ({ grow: Mesh.blur * 0.5, soft: Mesh.blur });

/** The shadow of a motif in the air, or of something as large as it that stands on the ground. */
export function cast({ mesh, lens, lamp, lampHeight, up }: Pen, name: MotifName, [x, y]: Point, z: number, size: number, angle = 0, thin = 1) {
  const k = Math.min(z * up, lampHeight * 0.7) / (lampHeight - Math.min(z * up, lampHeight * 0.7));
  put(mesh, lens, name, [x + (x - lamp[0]) * k, y + (y - lamp[1]) * k], 0, size * (1 + k) * up, angle, SHADOW, softly(), thin);
}

/** The shadow of something round and as high as it is wide. */
export function castBall(pen: Pen, middle: Point, radius: number) {
  for (const z of [0.4, 0.9, 1.4]) cast(pen, "round", middle, z * radius, radius * 0.96);
}

/** Small things that fly: confetti, petals, sparks. */
interface Bit {
  motif: MotifName;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  angle: number;
  spin: number;
  colour: Rgb;
  age: number;
  life: number;
  drag: number;
  weight: number;
  /** A light, and not a piece of paper. */
  spark: boolean;
}

interface Rocket {
  from: Point;
  to: Point;
  top: number;
  age: number;
  wait: number;
  colours: readonly Rgb[];
  shape: MotifName | "ball";
  size: number;
  done?: () => void;
}

interface Flash {
  at: Point;
  colour: Rgb;
  age: number;
}

const RISE = 0.85;
const MOST = 900;

export class Bits {
  private bits: Bit[] = [];
  private rockets: Rocket[] = [];
  private flashes: Flash[] = [];

  add(bit: Partial<Bit> & Pick<Bit, "motif" | "x" | "y" | "colour">) {
    if (this.bits.length >= MOST) return;
    this.bits.push({
      z: 0.5, vx: 0, vy: 0, vz: 0, size: 0.12, angle: between(0, TURN), spin: between(-5, 5), age: 0, life: 2, drag: 1.6, weight: 2.4, spark: false, ...bit,
    });
  }

  /** Throws a handful of things up from one place. */
  burst(from: Point, motifs: readonly MotifName[], colours: readonly Rgb[], { count = 26, z = 0.4, size = 0.14, far = 4.4, life = 2.6 } = {}) {
    for (let i = 0; i < count; i++) {
      const [angle, speed] = [between(0, TURN), between(0.25, 1) * far];
      this.add({
        motif: pick(motifs), colour: pick(colours), x: from[0], y: from[1], z, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, vz: between(3, 6.5),
        size: size * between(0.7, 1.3), life: life * between(0.7, 1.2),
      });
    }
  }

  /** Sends up a firework that opens as a ball or as a shape. */
  rocket(from: Point, colours: readonly Rgb[], { to = from, top = 5, shape = "ball" as Rocket["shape"], size = 3, wait = 0, done = undefined as Rocket["done"] } = {}) {
    if (this.rockets.length < 14) this.rockets.push({ from, to, top, age: 0, wait, colours, shape, size, done });
  }

  private open({ to: [x, y], top, colours, shape, size }: Rocket) {
    const colour = pick(colours);
    const other = pick(colours);
    const drag = 2.4;
    const spark = (dx: number, dy: number, dz: number, own: Rgb, life = between(1.3, 2)) =>
      this.add({
        motif: "dot", x, y, z: top, vx: dx * drag, vy: dy * drag, vz: dz * drag, size: between(0.05, 0.085), colour: own, life, drag, weight: 0.5, spark: true,
      });
    if (shape === "ball") {
      for (let i = 0; i < 54; i++) {
        const [angle, up] = [between(0, TURN), between(-1, 1)];
        const flat = Math.sqrt(1 - up * up) * size * between(0.9, 1.05);
        spark(Math.cos(angle) * flat, Math.sin(angle) * flat, up * size * 0.4, i % 3 ? colour : other);
      }
    } else {
      const { points } = MOTIFS[shape];
      const count = 48;
      for (let i = 0; i < count; i++) {
        const along = (i / count) * points.length;
        const [a, b] = [points[Math.floor(along)], points[(Math.floor(along) + 1) % points.length]];
        const t = along % 1;
        spark(lerp(a[0], b[0], t) * size, lerp(a[1], b[1], t) * size, 0, colour, 1.8);
        if (i % 2) spark(lerp(a[0], b[0], t) * size * 0.5, lerp(a[1], b[1], t) * size * 0.5, 0, other, 1.5);
      }
    }
    this.flashes.push({ at: [x, y], colour, age: 0 });
  }

  step(dt: number) {
    for (const bit of this.bits) {
      const slower = Math.exp(-bit.drag * dt);
      bit.vx *= slower;
      bit.vy *= slower;
      bit.vz = bit.vz * slower - bit.weight * dt;
      bit.x += bit.vx * dt;
      bit.y += bit.vy * dt;
      bit.z = Math.max(0.02, bit.z + bit.vz * dt);
      if (bit.z > 0.02) bit.angle += bit.spin * dt;
      bit.age += dt;
    }
    this.bits = this.bits.filter(({ age, life }) => age < life);
    for (const rocket of this.rockets) {
      if ((rocket.wait -= dt) > 0) continue;
      rocket.age += dt;
      if (rocket.age < RISE) continue;
      if (rocket.done) {
        rocket.done();
        this.flashes.push({ at: rocket.to, colour: rocket.colours[0], age: 0 });
      } else this.open(rocket);
    }
    this.rockets = this.rockets.filter(({ age }) => age < RISE);
    for (const flash of this.flashes) flash.age += dt;
    this.flashes = this.flashes.filter(({ age }) => age < 1.4);
  }

  draw(layer: Layer, { mesh, lens, dim, up }: Pen) {
    if (layer === "warm") {
      for (const { at, colour, age } of this.flashes) glow(mesh, lens, at, 0, 9, colour, 0.5 * (1 - age / 1.4) ** 2 * up);
    }
    if (layer === "air") {
      for (const { motif, x, y, z, size, angle, colour, age, life, spark } of this.bits) {
        const left = clamp((1 - age / life) * 2.5) * dim([x, y], z) * up;
        const thin = spark || z <= 0.02 ? 1 : 0.35 + 0.65 * Math.abs(Math.cos(angle * 1.7));
        put(mesh, lens, motif, [x, y], z, size, angle, colour, spark ? { alpha: left } : { alpha: left, own: 0.35 }, thin);
      }
      for (const { from, to, top, age, wait } of this.rockets) {
        if (wait > 0) continue;
        const t = 1 - (1 - age / RISE) ** 2;
        put(mesh, lens, "dot", [lerp(from[0], to[0], t), lerp(from[1], to[1], t)], top * t, 0.09, 0, [255, 240, 205], { alpha: up });
      }
    }
    if (layer === "sparks") {
      for (const { x, y, z, size, colour, age, life, spark } of this.bits) {
        if (spark) glow(mesh, lens, [x, y], z, size * 6, colour, clamp((1 - age / life) * 2) * 0.8 * dim([x, y], z) * up);
      }
      for (const { from, to, top, age, wait, colours } of this.rockets) {
        if (wait > 0) continue;
        for (let i = 0; i < 6; i++) {
          const t = 1 - (1 - Math.max(0, age - i * 0.035) / RISE) ** 2;
          const spot: Point = [lerp(from[0], to[0], t), lerp(from[1], to[1], t)];
          glow(mesh, lens, spot, top * t, 0.5 - i * 0.06, colours[0], (0.8 - i * 0.12) * dim(spot, top * t) * up);
        }
      }
    }
  }
}

/** Things that lie on the ground. Loose ones fly out of the way of the lamp. */
export interface Leaf {
  motif: MotifName;
  colour: Rgb;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  size: number;
  angle: number;
}

export class Litter {
  leaves: Leaf[] = [];
  loose = false;
  /** Slow devices get only half of them. */
  sparse = false;

  step({ dt, lamp, wind }: World) {
    if (!this.loose) return;
    const force = Math.min(1, Math.hypot(...wind) / 9);
    const slower = Math.exp(-3 * dt);
    for (const leaf of this.leaves) {
      const [dx, dy] = [leaf.x - lamp[0], leaf.y - lamp[1]];
      const d = Math.hypot(dx, dy);
      if (d < 1.7 && force > 0.05) {
        const push = (1 - d / 1.7) * force * 60 * dt;
        leaf.vx += (dx / (d || 1)) * push + wind[0] * push * 0.05;
        leaf.vy += (dy / (d || 1)) * push + wind[1] * push * 0.05;
      }
      const speed = Math.hypot(leaf.vx, leaf.vy);
      if (speed < 0.02) continue;
      leaf.vx *= slower;
      leaf.vy *= slower;
      leaf.x += leaf.vx * dt;
      leaf.y += leaf.vy * dt;
      leaf.z = Math.min(0.7, speed * 0.12);
      leaf.angle += speed * dt * 1.6;
    }
  }

  draw(layer: Layer, pen: Pen) {
    const { mesh, lens, dim, up } = pen;
    if (layer !== "flat") return;
    for (let i = 0; i < this.leaves.length; i += this.sparse ? 2 : 1) {
      const { motif, colour, x, y, z, size, angle } = this.leaves[i];
      put(mesh, lens, motif, [x, y], z, size, angle, colour, { own: 0, alpha: dim([x, y], z) * up });
    }
  }
}
