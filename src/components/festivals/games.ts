import type { FestivalId } from "@/data/festivals";
import { mix, rgb, type Rgb } from "../rooms/colour";
import type { Person } from "../rooms/crowd";
import { clamp, distance, lerp, smooth, TURN, type Point } from "../rooms/geometry";
import { angleTo, at, between, cast, castBall, ease, Game, pick, turnTo, walk, type Ground, type Layer, type Pen, type Prop, type World } from "./kit";
import { ball, glow, line, put, type MotifName } from "./motifs";
import * as props from "./props";

const c = (...colours: string[]) => colours.map(rgb);
const [WHITE, BLACK, GOLD, FIRE] = c("#ffffff", "#1d1a26", "#f4b93c", "#ffb14a");
const LIT = { own: 0 } as const;

/** How far around a thing the lamp still counts as being at it. */
const NEAR = 4.2;

/** A flame that never stands still. */
function flame({ mesh, lens, time, up }: Pen, spot: Point, z: number, size: number, seed: number) {
  const flicker = 1 + 0.12 * Math.sin(time * 11 + seed * 7) + 0.08 * Math.sin(time * 17 + seed * 3);
  const lean = 0.16 * Math.sin(time * 5 + seed * 5);
  put(mesh, lens, "flame", spot, z, size * flicker * up, lean, [255, 150, 44]);
  put(mesh, lens, "flame", spot, z + 0.02, size * 0.58 * flicker * up, lean, [255, 240, 178]);
}

/** New Year: four clicks write the year in the sky, one firework for each number. */
const DIGITS = ["01110100011000110001100011000101110", "00100011000010000100001000010001110", "01110100010000100010001000100011111", "11110000010000101110000010000111110", "00010001100101010010111110001000010", "11111100001111000001000011000101110", "00110010001000011110100011000101110", "11111000010001000100010000100001000", "01110100011000101110100011000101110", "01110100011000101111000010001001100"];

class WriteTheYear extends Game {
  private readonly year = String(new Date().getFullYear() + (new Date().getMonth() > 5 ? 1 : 0));
  private readonly colours = c("#ffd76a", "#ff7d9c", "#8fd8ff", "#c9a2ff");
  private sent = 0;
  private written: { x: number; y: number; age: number; dots: Point[] }[] = [];
  private rest = 0;
  /** Only the first and the last screen are wide enough for the show. */
  private shown = 0;

  click(from: Point, { whole }: World) {
    if (!whole || this.sent > 3) {
      this.ground.bits.rocket(from, this.colours);
      return true;
    }
    const n = this.sent++;
    const { left, right } = this.ground.view;
    const size = Math.min(0.72, (right - left) / 30);
    const [x, y] = [(n - 1.5) * 6.3 * size, 0];
    this.ground.bits.rocket(from, [this.colours[n]], {
      to: [x, y],
      top: 5.5,
      done: () => {
        const dots = [...DIGITS[Number(this.year[n])]].flatMap((is, i): Point[] => (is === "1" ? [[((i % 5) - 2) * size, (Math.floor(i / 5) - 3) * size]] : []));
        this.written.push({ x, y, age: 0, dots });
        if (this.written.length === 4) this.rest = 6;
      },
    });
    return true;
  }

  step({ dt, whole }: World) {
    this.shown = ease(this.shown, whole ? 1 : 0, 8, dt);
    for (const digit of this.written) digit.age += dt;
    // Nobody finished it, so it goes out again after a while.
    if (this.written[0]?.age > 25) this.rest ||= 0.01;
    if (!this.rest || (this.rest -= dt) > 0) return;
    this.written.forEach(({ x, y, dots }, n) => {
      for (const [dx, dy] of dots) {
        this.ground.bits.add({ motif: "dot", x: x + dx, y: y + dy, z: 5.5, vx: between(-1, 1), vy: between(-1, 1), size: 0.08, colour: this.colours[n], weight: 1.6, spark: true, life: between(1.2, 2.4) });
      }
    });
    this.written = [];
    this.sent = 0;
    this.rest = 0;
  }

  draw(layer: Layer, { mesh, lens, time }: Pen) {
    const up = this.shown;
    if ((layer !== "air" && layer !== "sparks") || up < 0.01) return;
    if (layer === "air" && this.written.length) {
      // The lights go down for the show.
      const dark = Math.min(1, this.written[0].age * 1.5) * (this.rest ? Math.min(1, this.rest * 1.5) : 1);
      mesh.sheet([-2000, -2000, 6000, 6000], [8, 10, 30], { alpha: 0.62 * dark * up });
    }
    this.written.forEach(({ x, y, age, dots }, n) => {
      const open = 1 - Math.exp(-age * 5);
      dots.forEach(([dx, dy], i) => {
        const spot: Point = [x + dx * open, y + dy * open];
        const blink = 0.8 + 0.2 * Math.sin(time * 6 + i * 2.4);
        if (layer === "air") put(mesh, lens, "dot", spot, 5.5, 0.23 * blink, 0, mix(this.colours[n], WHITE, 0.55), { alpha: up });
        else glow(mesh, lens, spot, 5.5, 1.15, this.colours[n], 0.85 * blink * up);
      });
    });
  }
}

/** Lunar New Year: a dragon follows the lamp and gets longer with every pearl. */
class Dragon extends Game {
  private trail: Point[] = [[-30, 0]];
  private length = 13;
  private angle = 0;
  private pearl: Point | null = null;
  private grown = 0;

  private newPearl(): Point {
    const { left, right, top, bottom } = this.ground.view;
    let spot: Point = [0, 0];
    for (let i = 0; i < 12; i++) {
      spot = [between(left + 2, right - 2), between(top + 3, bottom - 2)];
      if (this.ground.isOpen(spot)) break;
    }
    return spot;
  }

  step({ dt, lamp, time }: World) {
    this.pearl ??= this.newPearl();
    const head = this.trail[0];
    const far = distance(head, lamp);
    const wish = far > 1.2 ? angleTo(head, lamp) + 0.5 * Math.sin(time * 2.6) : this.angle + 0.9;
    this.angle = turnTo(this.angle, wish, 1 - Math.exp(-dt * 5));
    const next = at(head, this.angle, dt * clamp(far * 1.6, 2.4, 11));
    this.trail[0] = next;
    // The body goes exactly where the head was.
    if (!this.trail[1] || distance(next, this.trail[1]) > 0.16) this.trail.unshift(next);
    this.grown = ease(this.grown, this.length, 2, dt);
    this.trail.length = Math.min(this.trail.length, Math.ceil(this.length * 3) + 4);
    if (distance(next, this.pearl) < 1.1) {
      this.ground.bits.burst(this.pearl, ["dot", "spark"], c("#ffd76a", "#fff1c2", "#f0b23a"), { z: 3, count: 18, far: 3 });
      this.pearl = this.newPearl();
      this.length = Math.min(46, this.length + 3);
    }
  }

  draw(layer: Layer, pen: Pen) {
    const { mesh, lens, time, up, clear } = pen;
    const z = 3.3;
    const count = Math.floor(this.grown);
    const spine = (i: number) => this.trail[Math.min(this.trail.length - 1, i * 3)];
    const wide = (i: number) => (0.52 - 0.3 * (i / count) ** 1.6) * (1 + 0.05 * Math.sin(time * 5 - i));
    if (layer === "shadows") {
      for (let i = 0; i < count; i++) cast(pen, "round", spine(i), z, wide(i) * clear(spine(i), z));
      if (this.pearl) cast(pen, "round", this.pearl, 2.6, 0.3);
    }
    if (layer === "sparks" && this.pearl) glow(mesh, lens, this.pearl, 2.6, 1.5, GOLD, 0.35 * up);
    if (layer !== "air") return;
    if (this.pearl) {
      const beat = 0.32 + 0.03 * Math.sin(time * 4);
      put(mesh, lens, "round", this.pearl, 2.6, beat, 0, GOLD, { alpha: up });
      put(mesh, lens, "round", [this.pearl[0] - 0.07, this.pearl[1] - 0.08], 2.62, beat * 0.55, 0, [255, 239, 196], { alpha: up });
    }
    for (let i = count - 1; i > 0; i--) {
      const [a, b] = [spine(i), spine(i - 1)];
      const angle = angleTo(a, b);
      const r = wide(i) * clear(a, z);
      const alpha = up;
      if (r < 0.02) continue;
      if (i % 3 === 1) for (const side of [-1, 1]) put(mesh, lens, "flag", at(a, angle + side * 1.9, r * 1.05), z, r * 0.42, angle + side * 1.9 - Math.PI / 2, GOLD, { ...LIT, alpha });
      put(mesh, lens, "round", a, z, r, 0, i % 2 ? [206, 32, 46] : [226, 58, 48], { ...LIT, alpha });
      put(mesh, lens, "heart", a, z + 0.06, r * 0.5, angle + Math.PI / 2, i % 2 ? GOLD : [255, 214, 120], { ...LIT, alpha });
    }
    const head = this.trail[0];
    const alpha = up;
    // Behind text it gets small, as if it dived under it.
    const s = clear(head, z);
    if (s < 0.02) return;
    const on = (ahead: number, right: number): Point => at(at(head, this.angle, ahead * s), this.angle + Math.PI / 2, right * s);
    const draw = (name: MotifName, a: number, r: number, size: number, colour: Rgb, turn = 0, thin = 1) =>
      put(mesh, lens, name, on(a, r), z + 0.2, size * s, this.angle + turn, colour, { ...LIT, alpha }, thin);
    for (const side of [-1, 1]) {
      draw("leaf", -0.62, side * 0.42, 0.42, GOLD, Math.PI / 2 + Math.PI + side * 0.5, 0.7);
      line(mesh, lens, on(0.95, side * 0.2), z, on(0.75 + 0.1 * Math.sin(time * 4), side * 1.05), z, 0.06, GOLD, { ...LIT, alpha });
    }
    draw("gourd", -0.05, 0, 0.66, [206, 32, 46]);
    draw("egg", 0.6, 0, 0.44, [226, 58, 48], Math.PI / 2);
    for (const side of [-1, 1]) {
      draw("round", 0.22, side * 0.33, 0.2, WHITE);
      draw("dot", 0.29, side * 0.33, 0.1, BLACK);
      draw("dot", 0.88, side * 0.14, 0.05, BLACK);
      draw("leaf", 0.0, side * 0.36, 0.22, GOLD, Math.PI / 2 + side * 0.4, 0.7);
    }
  }
}

/** Mardi Gras: whoever catches beads starts to dance. */
class Beads extends Game {
  private strings: { from: Point; to: Point; age: number; colour: Rgb; done: boolean }[] = [];
  private dancing = new WeakMap<Person, number>();
  readonly worn = new WeakMap<Person, number>();
  private readonly colours = c("#7a35b8", "#2e9a55", "#eab92f");

  click(from: Point) {
    const turn = between(0, TURN);
    for (let i = 0; i < 6; i++) this.strings.push({ from, to: at(from, turn + (i / 6) * TURN, between(0.9, 3)), age: -i * 0.03, colour: this.colours[i % 3], done: false });
    this.strings = this.strings.slice(-40);
    return true;
  }

  step({ dt, people, time }: World) {
    for (const string of this.strings) {
      string.age += dt;
      if (string.done || string.age < 0.8) continue;
      string.done = true;
      const lucky = people.find((person) => person.shown > 0.5 && distance(person.at, string.to) < 1.1);
      if (!lucky) continue;
      string.age = 99;
      this.worn.set(lucky, Math.min(3, (this.worn.get(lucky) ?? 0) + 1));
      this.dancing.set(lucky, time + between(6, 10));
      this.ground.bits.burst(lucky.at, ["dot"], this.colours, { count: 7, far: 1.6, size: 0.08, life: 1 });
    }
    this.strings = this.strings.filter(({ age }) => age < 14);
    for (const person of people) {
      if ((this.dancing.get(person) ?? 0) < time) continue;
      person.angle += dt * 6 * Math.cos(time * 5 + person.luck * 9);
      person.velocity = [Math.cos(time * 4 + person.luck * 20) * 0.7, Math.sin(time * 4 + person.luck * 20) * 0.7];
      person.pace = 1;
      person.stride += dt * 9;
    }
  }

  draw(layer: Layer, pen: Pen) {
    if (layer !== "air" && layer !== "near" && layer !== "shadows") return;
    for (const { from, to, age, colour } of this.strings) {
      if (age < 0 || (layer === "near") !== age >= 0.8) continue;
      const t = Math.min(1, age / 0.8);
      const z = 0.05 + 6 * t * (1 - t);
      const middle: Point = [lerp(from[0], to[0], t), lerp(from[1], to[1], t)];
      const size = 0.34;
      const alpha = clamp(14 - age) * pen.up * pen.dim(middle, z);
      if (layer === "shadows") {
        if (z > 0.1) cast(pen, "round", middle, z, 0.2);
        continue;
      }
      for (let i = 0; i < 14; i++) put(pen.mesh, pen.lens, "dot", at(middle, (i / 14) * TURN + age * (t < 1 ? 5 : 0), size * (1 + 0.18 * Math.sin(i * 1.8))), z, 0.06, 0, colour, { ...LIT, alpha });
    }
  }
}

/** Valentine's Day: two people who carry a heart find each other. */
export class Hearts extends Game {
  private pairs: { a: Person; b: Person; since: number }[] = [];
  private together = new WeakSet<Person>();

  static carries = (person: Person) => person.luck < 0.5;
  isAlone = (person: Person) => Hearts.carries(person) && !this.together.has(person);

  step({ people, lamp, time, dt }: World) {
    const alone = people.filter((person) => this.isAlone(person) && person.shown > 0.6 && distance(person.at, lamp) < NEAR);
    for (const a of alone) {
      const b = alone.find((other) => other !== a && !this.together.has(other) && distance(other.at, a.at) < 1.05);
      if (!b || this.together.has(a)) continue;
      this.together.add(a).add(b);
      this.pairs.push({ a, b, since: time });
      a.bored = b.bored = 12;
      const middle: Point = [(a.at[0] + b.at[0]) / 2, (a.at[1] + b.at[1]) / 2];
      this.ground.bits.burst(middle, ["heart"], c("#dc3354", "#f0839b", "#ff5d7d"), { count: 14, far: 2.4, size: 0.18 });
    }
    this.pairs = this.pairs.filter(({ a, b }) => people.includes(a) && people.includes(b));
    for (const { a, b } of this.pairs) {
      const side = at(a.at, a.angle + Math.PI / 2, 0.68);
      b.at = this.ground.keep([ease(b.at[0], side[0], 7, dt), ease(b.at[1], side[1], 7, dt)], 0.4);
      b.angle = turnTo(b.angle, a.angle, 1 - Math.exp(-dt * 8));
      b.stride = a.stride;
      b.pace = a.pace;
      b.goal = a.goal;
    }
    // Everybody has found somebody. A last large heart, and it starts again.
    if (this.pairs.length < 2 || people.some(this.isAlone) || time - this.pairs[this.pairs.length - 1].since < 3) return;
    for (const { a } of this.pairs) this.ground.bits.burst(a.at, ["heart"], c("#dc3354", "#f0839b"), { count: 10, size: 0.2 });
    for (const person of people) this.together.delete(person);
    this.pairs = [];
  }

  draw(layer: Layer, { mesh, lens, time, up, dim }: Pen) {
    if (layer !== "air") return;
    for (const { a, b, since } of this.pairs) {
      const middle: Point = [(a.at[0] + b.at[0]) / 2, (a.at[1] + b.at[1]) / 2];
      const size = 0.34 * smooth((time - since) * 2) * (1 + 0.09 * Math.sin(time * 6 + since));
      put(mesh, lens, "heart", middle, 1.7, size, 0, [226, 40, 82], { own: 0.4, alpha: up * dim(middle) });
      put(mesh, lens, "dot", [middle[0] - size * 0.4, middle[1] - size * 0.38], 1.72, size * 0.2, 0, [255, 190, 204], { alpha: up * dim(middle) });
    }
  }
}

/** St. Patrick's Day: one clover has four leaves. Each one that is found is a coin for the pot. */
class LuckyClover extends Game {
  private pot: Point | undefined = this.ground.openPlaces(1, 0.75)[0];
  private lucky: Point = this.hide();
  private coins = 0;
  private found = 0;
  private glint = 0;

  private hide(): Point {
    const leaves = this.ground.litter.leaves;
    const { left, right, top, bottom } = this.ground.view;
    const seen = leaves.filter(({ x, y }) => this.ground.isOpen([x, y]) && x > left + 1 && x < right - 1 && y > top + 1 && y < bottom - 1);
    const leaf = pick(seen.length ? seen : leaves);
    return leaf ? [leaf.x + 0.1, leaf.y + 0.05] : [0, 0];
  }

  click(spot: Point) {
    if (distance(spot, this.lucky) > 0.8) return false;
    this.ground.bits.burst(this.lucky, ["round"], c("#ffd76a", "#f4b63f", "#ffe9ad"), { count: 30, size: 0.12 });
    this.coins = Math.min(24, this.coins + 3);
    this.found++;
    if (this.found % 5 === 0 && this.pot) this.ground.bits.burst(this.pot, ["round", "clover"], c("#ffd76a", "#4aa55c", "#2f8a48"), { count: 60, size: 0.16, far: 7 });
    this.lucky = this.hide();
    this.glint = 0;
    return true;
  }

  step({ dt, lamp }: World) {
    this.glint = ease(this.glint, distance(lamp, this.lucky) < 2.4 ? 1 : 0, 4, dt);
  }

  draw(layer: Layer, pen: Pen) {
    const { mesh, lens, time, up, dim } = pen;
    if (layer === "shadows" && this.pot) castBall(pen, this.pot, 0.6);
    if (layer !== "near") return;
    const alpha = up * dim(this.lucky);
    const size = 0.24 * (1 + this.glint * 0.12 * Math.sin(time * 5));
    put(mesh, lens, "lucky", this.lucky, 0.05, size * 1.16, 0.5, [24, 92, 48], { ...LIT, alpha });
    put(mesh, lens, "lucky", this.lucky, 0.06, size, 0.5, mix([64, 158, 82], GOLD, this.glint * 0.5), { ...LIT, alpha });
    if (!this.pot) return;
    put(mesh, lens, "round", this.pot, 0.3, 0.66, 0, [34, 36, 44], LIT);
    put(mesh, lens, "round", this.pot, 0.5, 0.56, 0, [58, 61, 72], LIT);
    put(mesh, lens, "round", this.pot, 0.5, 0.46, 0, [22, 23, 30], LIT);
    for (let i = 0; i < 6 + this.coins; i++) {
      const spot = at(this.pot, i * 2.4, 0.085 * Math.sqrt(i));
      put(mesh, lens, "round", spot, 0.42 + i * 0.012, 0.115, 0, [198, 140, 34], LIT);
      put(mesh, lens, "round", spot, 0.44 + i * 0.012, 0.09, 0, [255, 208, 92], LIT);
    }
  }
}

/** Easter: a chick comes out of every egg, and they all walk behind the lamp in one line. */
class Eggs extends Game {
  private readonly colours = [["#f27fa6", "#fff0f5"], ["#5cc79a", "#effaf4"], ["#f6c93b", "#fff7dc"], ["#5f9fe8", "#eef5ff"], ["#a273dc", "#f5eeff"]];
  private spots = this.ground.openPlaces(8, 0.55);
  private open = this.spots.map(() => 0);
  private trail: Point[] = [];
  private chicks: Point[] = [];
  private angles: number[] = [];
  private since = 0;

  props(): Prop[] {
    return this.spots.flatMap((spot, i) => (this.open[i] ? [] : [{ solids: props.egg(this.colours[i % 5][0], this.colours[i % 5][1]), at: spot, turn: i * 2.4, radius: 0.35 }]));
  }

  click(spot: Point, { time }: World) {
    const i = this.spots.findIndex((egg, n) => !this.open[n] && distance(egg, spot) < 1);
    if (i < 0) return false;
    this.open[i] = time || 0.001;
    if (!this.chicks.length) this.trail = [this.spots[i]];
    this.chicks.push(this.spots[i]);
    this.angles.push(0);
    this.ground.bits.burst(this.spots[i], ["petal"], c(this.colours[i % 5][0], "#fff6d8"), { count: 12, far: 2.2, size: 0.15, life: 1.6 });
    this.ground.changed();
    this.since = 0;
    return true;
  }

  step({ dt, lamp }: World) {
    if (!this.chicks.length) return;
    const leader = this.trail[0];
    if (distance(leader, lamp) > 1.1) {
      const next = this.ground.keep(walk(leader, lamp, dt * 2.7), 0.35);
      this.trail[0] = next;
      if (!this.trail[1] || distance(next, this.trail[1]) > 0.14) this.trail.unshift(next);
      this.trail.length = Math.min(this.trail.length, 80);
    }
    this.chicks = this.chicks.map((chick, i) => {
      const goal = this.trail[Math.min(this.trail.length - 1, i * 5)];
      const next = walk(chick, goal, dt * (i ? 3.4 : 2.8));
      if (distance(next, chick) > 0.004) this.angles[i] = turnTo(this.angles[i], angleTo(chick, next), 1 - Math.exp(-dt * 10));
      return next;
    });
    if (this.open.some((is) => !is) || (this.since += dt) < 25) return;
    // They are all out. New eggs, and the chicks go on their own way.
    for (const chick of this.chicks) this.ground.bits.burst(chick, ["petal"], c("#ffd84f", "#fff1b8"), { count: 8, far: 2 });
    this.chicks = [];
    this.angles = [];
    this.open = this.spots.map(() => 0);
    this.ground.changed();
  }

  draw(layer: Layer, pen: Pen) {
    const { mesh, lens, time, up, lamp } = pen;
    if (layer === "shadows") for (const chick of this.chicks) castBall(pen, chick, 0.24);
    if (layer !== "near") return;
    this.spots.forEach((spot, i) => {
      if (!this.open[i]) return;
      for (const side of [-1, 1]) {
        const half = at(spot, i * 2.4, side * 0.34);
        put(mesh, lens, "egg", half, 0.1, 0.3, i * 2.4 + side * 1.2, rgb(this.colours[i % 5][0]), LIT, 0.85);
        put(mesh, lens, "egg", half, 0.12, 0.2, i * 2.4 + side * 1.2, rgb(this.colours[i % 5][1]), LIT, 0.85);
      }
    });
    this.chicks.forEach((chick, i) => {
      const angle = this.angles[i] + 0.14 * Math.sin(time * 13 + i * 2);
      const size = 0.26 * up;
      for (const side of [-1, 1]) put(mesh, lens, "egg", at(chick, angle + side * 1.7, size * 0.75), 0.2, size * 0.6, angle + Math.PI / 2, [240, 184, 44], LIT, 0.7);
      ball(mesh, lens, chick, 0.24, size, lamp, [255, 231, 122], [236, 178, 44]);
      const head = at(chick, angle, size * 0.8);
      put(mesh, lens, "flag", at(head, angle, size * 0.62), 0.4, size * 0.26, angle - Math.PI / 2, [240, 128, 42], LIT);
      put(mesh, lens, "round", head, 0.44, size * 0.62, 0, [255, 226, 104], LIT);
      for (const side of [-1, 1]) put(mesh, lens, "dot", at(head, angle + side * 0.8, size * 0.4), 0.46, size * 0.12, 0, BLACK);
    });
  }
}

/** April Fools' Day: the letters don't stand straight, until somebody looks at them. */
class Crooked extends Game {
  turns = [0, 0, 0, 0, 0, 0];
  private wish = [0.13, -0.1, 0.15, -0.09, 0.12, -0.16];
  private straight = [0, 0, 0, 0, 0, 0];
  private at = -1;
  private rest = 0;

  point(letter: number) {
    this.at = letter;
  }

  step({ dt, time }: World) {
    if (this.at >= 0 && !this.rest) this.straight[this.at] = time + 14;
    const all = this.straight.every((until) => until > time);
    if (all && !this.rest) {
      this.rest = 3.5;
      const { left, right, top, bottom } = this.ground.view;
      for (const x of [0.3, 0.5, 0.7, 0.9]) this.ground.bits.burst([lerp(left, right, x), lerp(top, bottom, 0.5)], ["star", "round", "square"], c("#e4353f", "#f8cf33", "#2f69d2", "#2ea35a"), { z: 3, count: 34, size: 0.2, far: 7 });
    }
    if (this.rest && (this.rest -= dt) <= 0) {
      this.rest = 0;
      this.straight = this.straight.map(() => 0);
      this.wish = this.wish.map((angle) => -Math.sign(angle) * between(0.08, 0.19));
    }
    this.turns = this.turns.map((turn, i) => {
      const goal = this.straight[i] > time || this.rest ? 0 : this.wish[i];
      return Math.abs(goal - turn) < 0.0005 ? goal : ease(turn, goal, goal ? 1.6 : 7, dt);
    });
  }
}

/** Earth Day: plants come up wherever the lamp has been. */
class Garden extends Game {
  private static readonly WINGS = c("#f69634", "#5c8ee2", "#fae078");
  private static readonly BLOSSOM = c("#f0c94a", "#e76a8a", "#ffffff", "#8b6cd0", "#f08a3c");
  private plants: { at: Point; kind: number; born: number; angle: number }[] = [];
  private last: Point = [99, 99];
  private visitors: { at: Point; angle: number }[] = [];
  private grown = 0;

  constructor(ground: Ground) {
    super(ground);
    for (const spot of ground.places(14, 0.45)) this.plants.push({ at: spot, kind: Math.floor(between(0, 9)), born: -9, angle: between(0, TURN) });
  }

  step({ dt, lamp, time }: World) {
    if (distance(lamp, this.last) > 0.55) {
      this.last = lamp;
      for (let i = 0; i < 2; i++) {
        const spot = at(lamp, between(0, TURN), between(0.1, 1));
        if (!this.ground.isFree(spot, 0.3) || this.plants.some((plant) => distance(plant.at, spot) < 0.5)) continue;
        const kind = this.grown % 11 === 10 ? 9 : Math.floor(between(0, 9));
        this.plants.push({ at: spot, kind, born: time, angle: between(0, TURN) });
        if (++this.grown % 14 === 0 && this.visitors.length < 9) this.visitors.push({ at: spot, angle: 0 });
      }
      if (this.plants.length > 190) this.plants.shift();
    }
    for (const [i, visitor] of this.visitors.entries()) {
      const flowers = this.plants.filter(({ kind }) => kind > 3);
      const goal = flowers[(i * 7 + Math.floor(time / 4 + i * 0.7)) % (flowers.length || 1)]?.at ?? lamp;
      if (distance(visitor.at, goal) < 0.12) continue;
      visitor.angle = turnTo(visitor.angle, angleTo(visitor.at, goal) + 0.7 * Math.sin(time * 5 + i), 0.12);
      visitor.at = walk(visitor.at, at(visitor.at, visitor.angle, 1), dt * 2.2);
    }
  }

  draw(layer: Layer, pen: Pen) {
    const { mesh, lens, time, up, dim } = pen;
    if (layer === "shadows") for (const { at: spot, kind, born } of this.plants) if (kind > 3) cast(pen, "round", spot, kind === 9 ? 1.1 : 0.4, (kind === 9 ? 0.5 : 0.15) * smooth((time - born) / 1.6));
    if (layer === "near") {
      for (const { at: spot, kind, born, angle } of this.plants) {
        const size = smooth((time - born) / (kind === 9 ? 3 : 1.6)) * up;
        const alpha = dim(spot);
        const sway = 0.12 * Math.sin(time * 1.6 + spot[0]);
        const draw = (name: MotifName, z: number, s: number, turn: number, colour: Rgb, from: Point = spot) => put(mesh, lens, name, from, z, s * size, turn, colour, { ...LIT, alpha });
        if (kind === 9) {
          draw("gourd", 0.7, 0.62, angle, [44, 104, 62]);
          draw("gourd", 1.1, 0.46, angle + sway, [66, 138, 76]);
          draw("gourd", 1.45, 0.27, angle - sway, [104, 172, 92]);
          continue;
        }
        for (let i = 0; i < 4; i++) {
          const turn = angle + (i / 4) * TURN + sway;
          draw("leaf", 0.08, 0.2, turn + Math.PI / 2, i % 2 ? [64, 134, 74] : [98, 164, 82], at(spot, turn, 0.17 * size));
        }
        if (kind > 3) {
          draw(kind % 2 ? "flower" : "daisy", 0.4, 0.17, angle + sway, Garden.BLOSSOM[kind - 4]);
          draw("dot", 0.42, 0.055, 0, kind === 4 ? [178, 110, 30] : [250, 214, 96]);
        }
      }
    }
    if (layer === "air") this.visitors.forEach(({ at: spot, angle }, i) => butterfly(pen, spot, 1.2, angle, 0.26, time * 13 + i, Garden.WINGS[i % 3]));
  }
}

function butterfly({ mesh, lens, up, dim }: Pen, spot: Point, z: number, angle: number, size: number, beat: number, colour: Rgb) {
  const flap = 0.35 + 0.65 * Math.abs(Math.sin(beat));
  const alpha = dim(spot, z) * up;
  for (const side of [-1, 1]) {
    put(mesh, lens, "egg", at(spot, angle + side * 1.15, size * 0.62 * flap), z, size * 0.8, angle + side * 0.75 + Math.PI / 2, mix(colour, BLACK, 0.6), { own: 0.3, alpha }, 0.5 + flap * 0.5);
    put(mesh, lens, "egg", at(spot, angle + side * 1.15, size * 0.6 * flap), z + 0.01, size * 0.62, angle + side * 0.75 + Math.PI / 2, colour, { own: 0.5, alpha }, 0.5 + flap * 0.5);
    put(mesh, lens, "round", at(spot, angle + side * 2.25, size * 0.5 * flap), z, size * 0.42, 0, colour, { own: 0.4, alpha });
  }
  put(mesh, lens, "egg", spot, z + 0.03, size * 0.5, angle + Math.PI / 2, BLACK, { alpha }, 0.35);
}

/** Cinco de Mayo: five hits, and it rains sweets. */
class Pinata extends Game {
  private home: Point = this.ground.openPlaces(1, 2.1)[0] ?? this.ground.openPlaces(1, 1.2)[0] ?? this.ground.openPlaces(1, 0.5)[0] ?? [-2.7, 0];
  private swing: Point = [0, 0];
  private speed: Point = [0.5, 0];
  private hits = 0;
  private gone = 0;
  private sweets: { at: Point; from: Point; age: number; colour: Rgb }[] = [];
  private readonly colours = c("#e0457f", "#f39a2e", "#2f9e8f", "#7a4bb0", "#f3d23a");

  private get spot(): Point {
    return [this.home[0] + this.swing[0], this.home[1] + this.swing[1]];
  }

  click(ground: Point, _: World, atHeight: (z: number) => Point) {
    const from = atHeight(2.6);
    if (this.gone || distance(from, this.spot) > 1.9) {
      this.ground.bits.burst(ground, ["strip", "square"], this.colours);
      return true;
    }
    const away = angleTo(from, this.spot);
    this.speed = [this.speed[0] + Math.cos(away) * 3, this.speed[1] + Math.sin(away) * 3];
    this.ground.bits.burst(this.spot, ["strip"], this.colours, { z: 2.6, count: 14, size: 0.13 });
    if (++this.hits < 5) return true;
    this.gone = 9;
    this.ground.bits.burst(this.spot, ["strip", "square"], this.colours, { z: 2.6, count: 60, size: 0.17, far: 7 });
    for (let i = 0; i < 34; i++) {
      const to = this.ground.keep(at(this.spot, between(0, TURN), between(0.4, 4.6)), 0.3);
      this.sweets.push({ at: to, from: this.spot, age: -between(0, 0.3), colour: pick(this.colours) });
    }
    return true;
  }

  step({ dt, people, time }: World) {
    const pull = (i: 0 | 1) => (this.speed[i] - this.swing[i] * 7 * dt) * Math.exp(-0.7 * dt) + (i ? 0 : Math.sin(time * 0.8) * 0.12 * dt);
    this.speed = [pull(0), pull(1)];
    this.swing = [this.swing[0] + this.speed[0] * dt, this.swing[1] + this.speed[1] * dt];
    for (const sweet of this.sweets) sweet.age += dt;
    if (this.sweets.length) {
      for (const person of people) {
        if (distance(person.at, this.home) > 11) continue;
        const near = this.sweets.reduce((a, b) => (distance(a.at, person.at) < distance(b.at, person.at) ? a : b));
        person.goal = near.at;
        person.bored = Math.max(person.bored, 1);
        person.rest = 0;
        if (near.age > 1 && distance(person.at, near.at) < 0.55) near.age = 99;
      }
      this.sweets = this.sweets.filter(({ age }) => age < 14);
    }
    if (this.gone && (this.gone -= dt) <= 0) {
      this.gone = 0;
      this.hits = 0;
    }
  }

  draw(layer: Layer, pen: Pen) {
    const { mesh, lens, up, time, dim } = pen;
    const size = 1.25 * (this.gone ? smooth(1 - this.gone / 0.8) : 1) * up;
    const turn = time * 0.25 + this.swing[0] * 0.5;
    if (layer === "shadows") {
      if (size > 0.05) cast(pen, "star", this.spot, 2.6, size, turn);
      for (const { at: spot, age } of this.sweets) if (age > 0) cast(pen, "dot", spot, 0.2, 0.1);
    }
    if (layer === "near" || layer === "air") {
      for (const { at: spot, from, age, colour } of this.sweets) {
        const t = clamp(age / 0.9);
        if (age < 0 || (layer === "near") !== t >= 1) continue;
        const here: Point = [lerp(from[0], spot[0], t), lerp(from[1], spot[1], t)];
        const z = lerp(2.6, 0.12, t * t);
        const ink = { ...LIT, alpha: up * clamp(14 - age) * dim(here, z) };
        put(mesh, lens, "lozenge", here, z, 0.2, spot[0] * 9, mix(colour, WHITE, 0.45), ink, 0.75);
        put(mesh, lens, "round", here, z + 0.02, 0.115, 0, colour, ink);
      }
    }
    if (layer !== "air" || size < 0.05) return;
    const alpha = Math.max(0.35, dim(this.spot, 2.6)) * up;
    line(mesh, lens, this.home, 5.5, this.spot, 2.8, 0.05, [120, 84, 60], { alpha });
    for (let point = 0; point < 5; point++) {
      const away = turn - Math.PI / 2 + (point / 5) * TURN;
      for (let i = -1; i < 2; i++) put(mesh, lens, "strip", at(this.spot, away + i * 0.09, size * 1.2), 2.6, 0.2, away + i * 0.25 + 0.1 * Math.sin(time * 4 + point), this.colours[(point + i + 5) % 5], { ...LIT, alpha }, 1);
    }
    // Rings of cut paper, one inside the other.
    [1, 0.84, 0.68, 0.52, 0.36, 0.2].forEach((ring, i) => put(mesh, lens, "star", this.spot, 2.6 + i * 0.06, size * ring, turn, i % 2 ? this.colours[(i + this.hits) % 5] : mix(this.colours[(i + this.hits) % 5], WHITE, 0.2), { ...LIT, alpha }));
  }
}

/** People who come close to a thing together with the lamp do something there, each of them once in a while. */
abstract class Gather extends Game {
  protected spot: Point | undefined;
  protected readonly reach: number = 1.9;
  protected busy = new WeakMap<Person, number>();

  step(world: World) {
    const { people, lamp, time } = world;
    if (!this.spot || distance(lamp, this.spot) > NEAR) return;
    for (const person of people) {
      if (person.shown < 0.5 || (this.busy.get(person) ?? 0) > time || distance(person.at, this.spot) > this.reach) continue;
      this.busy.set(person, time + 25);
      person.bored = 6;
      this.arrive(person, world);
    }
  }

  protected abstract arrive(person: Person, world: World): void;
}

/** Mother's Day: everybody puts their flowers into the same vase. */
export class Vase extends Gather {
  protected spot = this.ground.places(1, 1)[0];
  private static readonly COLOURS = c("#e77a98", "#f7b7c6", "#ffffff", "#f2c14e", "#c9567a");
  private flowers: number[] = [0, 0, 0];
  private time = 0;

  hasGiven = (person: Person) => (this.busy.get(person) ?? 0) > this.time;

  props(): Prop[] {
    return this.spot ? [{ solids: props.vase(), at: this.spot, radius: 0.55 }] : [];
  }

  protected arrive(_: Person, { time }: World) {
    for (let i = 0; i < 2; i++) this.flowers.push(time);
    this.ground.bits.burst(this.spot!, ["petal"], c("#f7b7c6", "#e77a98", "#f2c14e"), { count: 8, far: 1.8, z: 1 });
    if (this.flowers.length < 34) return;
    this.ground.bits.burst(this.spot!, ["petal", "flower"], c("#e77a98", "#f7b7c6", "#f2c14e", "#ffffff"), { count: 90, far: 8, z: 1.4, size: 0.2, life: 4 });
    this.flowers = [0, 0, 0];
  }

  step(world: World) {
    this.time = world.time;
    super.step(world);
  }

  draw(layer: Layer, pen: Pen) {
    const { mesh, lens, time, up } = pen;
    if (!this.spot || (layer !== "air" && layer !== "shadows")) return;
    const spread = 0.17;
    if (layer === "shadows") return cast(pen, "round", this.spot, 1.2, spread * Math.sqrt(this.flowers.length) + 0.1);
    this.flowers.forEach((_, n) => {
      const i = this.flowers.length - 1 - n;
      const size = smooth((time - this.flowers[i]) * 2.5) * up;
      const turn = i * 2.4;
      const spot = at(this.spot!, turn, spread * Math.sqrt(i) + 0.02 * Math.sin(time + i));
      const z = 0.95 - i * 0.012;
      if (i % 3 === 0) put(mesh, lens, "leaf", at(spot, turn, 0.2), z - 0.05, 0.3 * size, turn + Math.PI / 2, [74, 138, 84], LIT);
      const colour = Vase.COLOURS[i % 5];
      put(mesh, lens, i % 2 ? "flower" : "daisy", spot, z, 0.23 * size, turn, mix(colour, [90, 30, 60], 0.18), LIT);
      put(mesh, lens, i % 2 ? "flower" : "daisy", spot, z + 0.02, 0.19 * size, turn + 0.3, colour, LIT);
      put(mesh, lens, "dot", spot, z + 0.04, 0.06 * size, 0, [250, 220, 120], LIT);
    });
  }
}

/** Bonfire Night: everybody who comes to the fire brings a piece of wood. */
class Bonfire extends Gather {
  protected spot = this.ground.places(1, 1.7)[0] ?? this.ground.places(1, 0.8)[0];
  protected readonly reach = 2.9;
  private heat = 0.35;
  private shown = 0.35;
  private readonly colours = c("#ff8a3a", "#7fe08a", "#ffd76a", "#ff6a8a");

  props(): Prop[] {
    return this.spot ? [{ solids: props.logs(), at: this.spot, radius: 1 }] : [];
  }

  click(from: Point) {
    this.ground.bits.rocket(from, this.colours);
    return true;
  }

  protected arrive(person: Person) {
    this.heat = Math.min(1.25, this.heat + 0.09);
    this.ground.bits.add({ motif: "strip", x: person.at[0], y: person.at[1], z: 1, vx: (this.spot![0] - person.at[0]) * 1.8, vy: (this.spot![1] - person.at[1]) * 1.8, vz: 3, size: 0.2, colour: [122, 77, 42], life: 0.8 });
    if (this.heat < 1.25) return;
    for (let i = 0; i < 9; i++) this.ground.bits.rocket(at(this.spot!, i * 2.2, 1.6), this.colours, { to: at(this.spot!, i * 2.4, 2 + i * 0.8), wait: i * 0.28, size: 3.4 });
    this.heat = 0.6;
  }

  step(world: World) {
    super.step(world);
    this.heat = Math.max(0.35, this.heat - world.dt * 0.004);
    this.shown = ease(this.shown, this.heat, 2, world.dt);
    if (!this.spot || Math.random() > world.dt * 14 * this.shown) return;
    this.ground.bits.add({ motif: "dot", x: this.spot[0] + between(-0.5, 0.5), y: this.spot[1] + between(-0.5, 0.5), z: 1, vx: between(-0.4, 0.4), vy: between(-0.4, 0.4), vz: between(1.5, 3), size: 0.05, colour: FIRE, drag: 0.1, weight: -0.4, life: between(1.2, 2.4), spark: true });
  }

  draw(layer: Layer, pen: Pen) {
    const { mesh, lens, time, up } = pen;
    if (!this.spot) return;
    if (layer === "warm") {
      const flicker = 1 + 0.04 * Math.sin(time * 9) + 0.03 * Math.sin(time * 23);
      glow(mesh, lens, this.spot, 0, (6 + this.shown * 9) * flicker, [255, 138, 48], (0.5 + this.shown * 0.35) * up);
    }
    if (layer === "sparks") glow(mesh, lens, this.spot, 1, 1.6 + this.shown * 2.4, [255, 120, 36], 0.55 * up);
    if (layer !== "air") return;
    const colours = c("#e2531d", "#f5842a", "#ffb53f", "#fff0b0");
    colours.forEach((colour, ring) => {
      const count = 9 - ring * 2;
      for (let i = 0; i < count; i++) {
        const turn = (i / count) * TURN + ring * 0.6;
        const far = this.shown * (0.75 - ring * 0.23);
        const lick = 1 + 0.25 * Math.sin(time * (7 + ring) + i * 2.1) + 0.12 * Math.sin(time * 15 + i);
        put(mesh, lens, "flame", at(this.spot!, turn, far), 0.6 + ring * 0.3, this.shown * (0.74 - ring * 0.14) * lick * up, turn + Math.PI / 2 + 0.2 * Math.sin(time * 4 + i), colour);
      }
    });
  }
}

/** Father's Day: the lamp is the wind, and kites fly where it blows. */
export class Kites extends Game {
  private flying = new Map<Person, { at: Point; speed: Point; loop: number }>();
  private readonly colours = [["#e4574a", "#f2bd3d"], ["#3d74c9", "#ffffff"], ["#2f9a7f", "#f2bd3d"], ["#8b57c0", "#f3a9bd"], ["#f08a2e", "#3d74c9"]];

  static flies = (person: Person) => person.luck < 0.22;

  click(_: Point, __: World, atHeight: (z: number) => Point) {
    const from = atHeight(4.4);
    for (const kite of this.flying.values()) {
      const d = distance(kite.at, from);
      if (d > 9) continue;
      const away = angleTo(from, kite.at);
      kite.speed = [kite.speed[0] + (Math.cos(away) * 60) / (d + 3), kite.speed[1] + (Math.sin(away) * 60) / (d + 3)];
      kite.loop = 1;
    }
    return true;
  }

  step({ dt, people, wind, lamp, time }: World) {
    const flyers = people.filter(Kites.flies).slice(0, 14);
    for (const person of this.flying.keys()) if (!flyers.includes(person)) this.flying.delete(person);
    for (const person of flyers) {
      let kite = this.flying.get(person);
      if (!kite) this.flying.set(person, (kite = { at: person.at, speed: [0, 0], loop: 0 }));
      const own = person.luck * 60;
      const gust = 3.1 + 0.7 * Math.sin(time * 0.7 + own);
      const breeze = -0.7 + 0.35 * Math.sin(time * 0.23) + 0.25 * Math.sin(time * 1.1 + own);
      const near = clamp(1 - distance(kite.at, lamp) / 7);
      const goal = at(person.at, breeze, gust);
      const pull = (i: 0 | 1) => (kite.speed[i] + ((goal[i] - kite.at[i]) * 5 + wind[i] * near * 4) * dt) * Math.exp(-1.7 * dt);
      kite.speed = [pull(0), pull(1)];
      if (Math.hypot(...wind) * near > 9) kite.loop = 1;
      kite.loop = Math.max(0, kite.loop - dt * 0.9);
      const next: Point = [kite.at[0] + kite.speed[0] * dt, kite.at[1] + kite.speed[1] * dt];
      const far = distance(person.at, next);
      kite.at = far > 6.5 ? at(person.at, angleTo(person.at, next), 6.5) : next;
    }
  }

  draw(layer: Layer, pen: Pen) {
    if (layer !== "air" && layer !== "shadows") return;
    const { mesh, lens, up, dim, time } = pen;
    for (const [person, kite] of this.flying) {
      const z = 4.4;
      const angle = angleTo(person.at, kite.at) + Math.PI / 2 + Math.sin(kite.loop * TURN) * 1.4;
      if (layer === "shadows") {
        cast(pen, "lozenge", kite.at, z, 0.62 * person.shown, angle);
        continue;
      }
      const alpha = Math.max(0.15, dim(kite.at, z)) * person.shown * up;
      const [main, other] = this.colours[Math.floor(person.luck * 997) % 5].map(rgb);
      line(mesh, lens, person.at, 0.7, kite.at, z, 0.025, [245, 248, 252], { alpha: alpha * 0.8 });
      const tail = angle + Math.PI / 2;
      let end = at(kite.at, tail, 0.68);
      for (let i = 0; i < 6; i++) {
        const next = at(end, tail + 0.55 * Math.sin(time * 5 - i * 0.9 + person.luck * 30), 0.22);
        line(mesh, lens, end, z, next, z, 0.03, main, { ...LIT, alpha });
        if (i % 2) put(mesh, lens, "strip", next, z, 0.11, tail + Math.PI / 2, other, { ...LIT, alpha });
        end = next;
      }
      put(mesh, lens, "lozenge", kite.at, z, 0.66, angle, main, { ...LIT, alpha });
      put(mesh, lens, "lozenge", at(kite.at, angle - Math.PI / 2, 0.16), z + 0.02, 0.4, angle, other, { ...LIT, alpha });
      line(mesh, lens, at(kite.at, angle - Math.PI / 2, 0.7), z + 0.03, at(kite.at, angle + Math.PI / 2, 0.7), z + 0.03, 0.035, mix(main, BLACK, 0.4), { alpha });
    }
  }
}

/** The solstice: sunflowers open for the lamp and turn to it. When all of them are open, the bees come. */
class Sunflowers extends Game {
  private flowers = this.ground.places(26, 0.42).map((spot) => ({ at: spot, open: 0.15, until: 0, tilt: [0, 0] as Point }));
  private bees: Point[] = [];

  step({ dt, lamp, time }: World) {
    for (const flower of this.flowers) {
      if (distance(flower.at, lamp) < 2.4) flower.until = time + 40;
      flower.open = ease(flower.open, flower.until > time ? 1 : 0.15, 2.6, dt);
      const angle = angleTo(flower.at, lamp);
      flower.tilt = [ease(flower.tilt[0], Math.cos(angle), 3, dt), ease(flower.tilt[1], Math.sin(angle), 3, dt)];
    }
    if (!this.bees.length && this.flowers.length && this.flowers.every(({ until }) => until > time)) {
      this.bees = this.flowers.slice(0, 16).map(({ at: spot }) => spot);
      for (const { at: spot } of this.flowers) {
        this.ground.bits.burst(spot, ["petal"], c("#f7c12f", "#ffd95e"), { count: 5, far: 2 });
      }
    }
    if (this.bees.length && !this.flowers.some(({ until }) => until > time)) this.bees = [];
    this.bees = this.bees.map((bee, i) => {
      const goal = this.flowers[(i + Math.floor(time / 3 + i * 0.37)) % this.flowers.length].at;
      return walk(bee, at(goal, time * 6 + i, 0.5), dt * 5);
    });
  }

  draw(layer: Layer, pen: Pen) {
    const { mesh, lens, up, dim, time } = pen;
    if (layer === "shadows") for (const { at: spot, open } of this.flowers) cast(pen, "round", spot, 1, 0.24 + 0.28 * open);
    if (layer === "near") {
      for (const { at: spot, open, tilt } of this.flowers) {
        const alpha = dim(spot);
        const size = (0.26 + 0.34 * open) * up;
        const turn = spot[0] * 3;
        for (let i = 0; i < 3; i++) put(mesh, lens, "leaf", at(spot, turn + i * 2.1, 0.36), 0.2, 0.32 * up, turn + i * 2.1 + Math.PI / 2, [78, 138, 66], { ...LIT, alpha });
        const face: Point = [spot[0] + tilt[0] * 0.16, spot[1] + tilt[1] * 0.16];
        put(mesh, lens, "daisy", face, 0.9, size * 1.05, turn, mix([96, 148, 62], [226, 148, 24], open), { ...LIT, alpha });
        put(mesh, lens, "daisy", face, 0.94, size * 0.9, turn + 0.35, mix([124, 172, 76], [255, 205, 52], open), { ...LIT, alpha });
        const heart: Point = [face[0] + tilt[0] * 0.05, face[1] + tilt[1] * 0.05];
        put(mesh, lens, "round", heart, 1, size * 0.48, 0, [98, 56, 26], { ...LIT, alpha });
        put(mesh, lens, "round", [heart[0] + tilt[0] * 0.03, heart[1] + tilt[1] * 0.03], 1.02, size * 0.3, 0, [142, 88, 38], { ...LIT, alpha });
      }
    }
    if (layer === "air") {
      this.bees.forEach((bee, i) => {
        const angle = time * 6 + i + Math.PI / 2;
        for (const side of [-1, 1]) put(mesh, lens, "egg", at(bee, angle + side * 1.7, 0.11), 1.8, 0.11, angle + side, WHITE, { alpha: 0.75 * up }, 0.6);
        put(mesh, lens, "egg", bee, 1.82, 0.12, angle + Math.PI / 2, [250, 190, 40], { alpha: up }, 0.9);
        put(mesh, lens, "strip", bee, 1.84, 0.06, angle + Math.PI / 2, BLACK, { alpha: up }, 1);
      });
    }
  }
}

/** The Fourth of July: put up as many rockets as you like. They go off one after the other when you stop. */
class Finale extends Game {
  private ready: { at: Point; planted: number }[] = [];
  private quiet = 0;
  private readonly colours = c("#ff5a62", "#ffffff", "#6f9bff");

  click(from: Point, { time }: World) {
    if (this.ready.length < 12) this.ready.push({ at: from, planted: time });
    this.quiet = 0;
    return true;
  }

  step({ dt }: World) {
    if (!this.ready.length || (this.quiet += dt) < 1.3) return;
    this.ready.forEach(({ at: spot }, i) => {
      this.ground.bits.rocket(spot, [this.colours[i % 3], WHITE], { wait: i * 0.24, shape: i % 2 ? "ball" : "star", size: 2.3 + this.ready.length * 0.2, top: 4 + (i % 3) });
    });
    this.ready = [];
  }

  draw(layer: Layer, pen: Pen) {
    const { mesh, lens, time, up } = pen;
    this.ready.forEach(({ at: spot, planted }, i) => {
      const size = smooth((time - planted) * 5) * up;
      if (layer === "shadows") cast(pen, "round", spot, 0.8, 0.14);
      if (layer === "near") {
        line(mesh, lens, [spot[0] + 0.05, spot[1] + 0.42 * size], 0, spot, 0.9, 0.05, [222, 184, 130], LIT);
        put(mesh, lens, "round", spot, 1, 0.19 * size, 0, this.colours[i % 3], { own: 0.3 });
        put(mesh, lens, "spark", spot, 1.1, 0.13 * size, time, i % 3 === 1 ? this.colours[0] : WHITE);
      }
      if (layer === "sparks") glow(mesh, lens, [spot[0] + 0.05, spot[1] + 0.42], 0.1, 0.5 + 0.15 * Math.sin(time * 40 + i), [255, 210, 120], 0.8 * up);
    });
  }
}

/** Oktoberfest: when a table is full, everybody says cheers. */
export class Tables extends Game {
  private tables = this.ground.places(3, 1.75).map((spot) => ({ at: spot, turn: 0, guests: [] as { person: Person; seat: Point }[], cheers: 0 }));
  private tired = new WeakMap<Person, number>();

  props(): Prop[] {
    return this.tables.map(({ at: spot, turn }) => ({ solids: props.table(), at: spot, turn, radius: 1.35 }));
  }

  step({ people, lamp, time, dt }: World) {
    for (const table of this.tables) {
      table.guests = table.guests.filter(({ person }) => people.includes(person));
      if (!table.cheers && distance(lamp, table.at) < NEAR) {
        for (const person of people) {
          if (table.guests.length > 3) break;
          if ((this.tired.get(person) ?? 0) > time || person.shown < 0.5 || distance(person.at, table.at) > 3.1) continue;
          const n = table.guests.length;
          table.guests.push({ person, seat: [table.at[0] + (n % 2 ? 0.62 : -0.62), table.at[1] + (n < 2 ? -0.88 : 0.88)] });
          this.tired.set(person, Infinity);
          if (n < 3) continue;
          table.cheers = 3.4;
          this.ground.bits.burst(table.at, ["dot", "round"], c("#ffffff", "#f7cf6a", "#fff7e4"), { z: 1.4, count: 46, size: 0.12, far: 3.4 });
        }
      }
      for (const { person, seat } of table.guests) {
        person.at = [ease(person.at[0], seat[0], 6, dt), ease(person.at[1], seat[1], 6, dt)];
        person.angle = turnTo(person.angle, seat[1] < table.at[1] ? Math.PI / 2 : -Math.PI / 2, 1 - Math.exp(-dt * 8));
        person.pace = 0;
        person.velocity = [0, 0];
      }
      if (!table.cheers || (table.cheers -= dt) > 0) continue;
      table.cheers = 0;
      for (const { person } of table.guests) {
        person.bored = between(8, 14);
        person.goal = at(table.at, between(0, TURN), 8);
        this.tired.set(person, time + 25);
      }
      table.guests = [];
    }
  }

  draw(layer: Layer, { mesh, lens, up }: Pen) {
    if (layer !== "air") return;
    for (const { at: spot, guests, cheers } of this.tables) {
      const meet = cheers ? Math.sin(clamp((3.4 - cheers) / 1.4) * Math.PI) : 0;
      for (const { seat } of guests) {
        const from: Point = [seat[0], lerp(seat[1], spot[1], 0.55)];
        const mug: Point = [lerp(from[0], spot[0] + (from[0] - spot[0]) * 0.3, meet), lerp(from[1], spot[1] + (from[1] - spot[1]) * 0.35, meet)];
        put(mesh, lens, "round", mug, 0.8 + meet * 0.8, 0.15 * up, 0, [226, 160, 40], LIT);
        put(mesh, lens, "round", mug, 0.86 + meet * 0.8, 0.11 * up, 0, [255, 250, 236], LIT);
      }
    }
  }
}

/** Small lights that the lamp lights, one after the other. */
abstract class Lights extends Game {
  protected spots: Point[] = [];
  protected lit: number[] = [];
  protected abstract readonly high: number;
  protected done = 0;

  step({ dt, lamp, time }: World) {
    this.spots.forEach((spot, i) => {
      if (this.lit[i] || distance(spot, lamp) > 1.15) return;
      this.lit[i] = Math.max(0.001, time);
      this.onLight?.(spot);
    });
    if (!this.done && this.spots.length && this.lit.every(Boolean)) {
      this.done = 22;
      this.onAll();
    }
    if (this.done && (this.done -= dt) <= 0) {
      this.done = 0;
      this.lit = this.lit.map(() => 0);
      this.onDark();
    }
  }

  protected share() {
    return this.lit.filter(Boolean).length / (this.lit.length || 1);
  }

  protected onLight?(spot: Point): void;
  protected onAll() {}
  protected onDark() {}

  draw(layer: Layer, pen: Pen) {
    const { mesh, lens, time, up } = pen;
    this.spots.forEach((spot, i) => {
      if (!this.lit[i]) return;
      const on = smooth((time - this.lit[i]) * 2.5) * (this.done ? clamp(this.done) : 1);
      if (layer === "warm") glow(mesh, lens, spot, 0, 2.7 + 0.1 * Math.sin(time * 8 + i), [255, 164, 66], 0.6 * on * up);
      if (layer === "near") flame(pen, [spot[0], spot[1] - 0.04], this.high, 0.17 * on, i);
      if (layer === "sparks") glow(mesh, lens, spot, this.high, 0.6, [255, 190, 90], 0.45 * on * up);
    });
  }
}

/** Diwali: every small lamp that burns adds a ring to the pattern on the ground. */
class Diyas extends Lights {
  protected readonly high = 0.16;
  private middle: Point | undefined;
  private size = 1;
  private grown = 0;
  private readonly colours = c("#ff4f8b", "#ffb02e", "#25b8a8", "#a45ce0", "#fff0c9", "#ff6b3d");

  constructor(ground: Ground) {
    super(ground);
    for (const size of [2.9, 2.5, 2.1, 1.7, 1.3, 1]) {
      this.size = size;
      this.middle = ground.places(1, size)[0];
      if (this.middle) break;
    }
    this.spots = ground.places(15, 0.36);
    this.lit = this.spots.map(() => 0);
  }

  props(): Prop[] {
    return this.spots.map((spot) => ({ solids: props.clayLamp(), at: spot, radius: 0.24 }));
  }

  protected onAll() {
    if (!this.middle) return;
    for (let i = 0; i < 7; i++) this.ground.bits.rocket(at(this.middle, i, 1), this.colours, { to: at(this.middle, i * 2.4, 1 + i), wait: 0.6 + i * 0.3 });
  }

  step(world: World) {
    super.step(world);
    this.grown = ease(this.grown, this.share(), 1.8, world.dt);
  }

  draw(layer: Layer, pen: Pen) {
    if (layer === "flat" && this.middle) this.pattern(pen, this.middle);
    super.draw(layer, pen);
  }

  /** Rings of petals and dots in coloured powder, from the middle outwards. */
  private pattern({ mesh, lens, up, dim }: Pen, middle: Point) {
    const rings = 7;
    const alpha = up * dim(middle);
    const ink = { own: 0.35, alpha };
    const s = this.size / 2.7;
    for (let ring = rings; ring > 0; ring--) {
      const on = smooth(this.grown * (rings + 1) - ring + 1);
      if (on < 0.01) continue;
      const count = ring < 3 ? 8 : 16;
      const far = ring * 0.36 * s;
      const colour = this.colours[ring % 6];
      for (let i = 0; i < count; i++) {
        const angle = ((i + (ring % 2) / 2) / count) * TURN;
        const spot = at(middle, angle, far);
        const size = (count === 8 ? 0.3 : 0.12 + ring * 0.032) * s * on;
        if (ring % 3 === 0) put(mesh, lens, "dot", spot, 0, size * 0.62, 0, colour, ink);
        else {
          put(mesh, lens, "leaf", spot, 0, size, angle + Math.PI / 2, colour, ink, 1.1);
          put(mesh, lens, "leaf", spot, 0, size * 0.55, angle + Math.PI / 2, this.colours[(ring + 4) % 6], ink, 1);
        }
      }
    }
    put(mesh, lens, "daisy", middle, 0, 0.3 * s, 0, this.colours[4], ink);
    put(mesh, lens, "dot", middle, 0, 0.13 * s, 0, this.colours[5], ink);
  }
}

/** The Day of the Dead: every candle brings a butterfly, and together they find the way to the altar. */
class Butterflies extends Lights {
  protected readonly high = 0.6;
  private altar: Point | undefined = this.ground.places(1, 1.5)[0] ?? this.ground.places(1, 1)[0];
  private flying: { at: Point; angle: number }[] = [];

  constructor(ground: Ground) {
    super(ground);
    this.spots = ground.places(12, 0.4);
    this.lit = this.spots.map(() => 0);
  }

  props(): Prop[] {
    const candles = this.spots.map((spot) => ({ solids: props.candle(0.5), at: spot, radius: 0.2 }));
    return this.altar ? [...candles, { solids: props.altar(), at: this.altar, radius: 1.05 }] : candles;
  }

  protected onLight(spot: Point) {
    this.flying.push({ at: spot, angle: between(0, TURN) });
  }

  protected onAll() {
    if (this.altar) this.ground.bits.burst(this.altar, ["daisy", "petal"], c("#ff9d1f", "#ffb93f", "#f27a1a"), { count: 80, far: 8, z: 1.4, size: 0.2, life: 4 });
  }

  protected onDark() {
    this.flying = [];
  }

  step(world: World) {
    super.step(world);
    const { dt, time, lamp } = world;
    this.flying.forEach((one, i) => {
      const home = this.altar ?? lamp;
      // Until all candles burn they stay around their own one, and drift to the altar now and then.
      const goal = this.done || (time / 7 + i * 0.6) % 3 < 1 ? at(home, time * 0.8 + i * 1.7, 1.5 + (i % 3) * 0.4) : at(this.spots[i % this.spots.length], time * 0.9 + i, 1.1);
      one.angle = turnTo(one.angle, angleTo(one.at, goal) + 0.6 * Math.sin(time * 4 + i * 2), 1 - Math.exp(-dt * 5));
      one.at = at(one.at, one.angle, dt * 2.6);
    });
  }

  draw(layer: Layer, pen: Pen) {
    super.draw(layer, pen);
    const { mesh, lens, time, up } = pen;
    if (this.altar) {
      if (layer === "warm") glow(mesh, lens, this.altar, 0, 4, [255, 150, 60], 0.5 * up);
      if (layer === "air") {
        for (let i = 0; i < 9; i++) {
          const spot: Point = [this.altar[0] - 0.8 + i * 0.2, this.altar[1] - 0.5 - 0.16 * Math.sin((i / 8) * Math.PI)];
          put(mesh, lens, "daisy", spot, 1.5, 0.2, i, i % 2 ? [255, 157, 31] : [255, 190, 66], { own: 0.6 });
        }
        for (const x of [-0.6, -0.2, 0.2, 0.6]) flame(pen, [this.altar[0] + x, this.altar[1] + 0.42], 0.7, 0.1, x * 9);
      }
    }
    if (layer === "shadows") for (const { at: spot } of this.flying) cast(pen, "round", spot, 1.4, 0.2);
    if (layer === "air") this.flying.forEach(({ at: spot, angle }, i) => butterfly(pen, spot, 1.5, angle, 0.36, time * 10 + i * 2, [248, 138, 34]));
  }
}

/** Halloween: the pumpkins only move when the lamp is somewhere else. */
class Pumpkins extends Game {
  private all = this.ground.places(9, 0.6).map((spot, i) => ({ at: spot, home: spot, angle: 1.5, awake: 0, size: 0.44 + 0.07 * (i % 3), hop: 0 }));

  click(from: Point) {
    const near = this.all.find((one) => distance(one.at, from) < 1);
    if (!near) {
      this.ground.bits.burst(from, ["bat"], c("#5a4680", "#74589e"), { count: 9, size: 0.3, far: 6, z: 1 });
      return true;
    }
    near.hop = 1;
    near.home = this.ground.keep(at(near.at, angleTo(from, near.at), 5), 0.6);
    this.ground.bits.burst(near.at, ["dot"], c("#ff9a3c", "#ffd08a"), { count: 12, size: 0.07, far: 2 });
    return true;
  }

  step({ dt, lamp }: World) {
    for (const one of this.all) {
      const d = distance(one.at, lamp);
      const seen = d < 3.2;
      one.awake = ease(one.awake, seen ? 1 : 0.12, seen ? 6 : 1.4, dt);
      one.angle = turnTo(one.angle, angleTo(one.at, lamp), 1 - Math.exp(-dt * (seen ? 8 : 2)));
      if (one.hop) {
        one.hop = Math.max(0, one.hop - dt * 1.6);
        one.at = this.ground.keep(walk(one.at, one.home, dt * 8), one.size);
        continue;
      }
      // Not all the way: nobody likes a crowd of pumpkins around the lamp.
      if (seen || d > 12) continue;
      let next = walk(one.at, lamp, dt * 0.85);
      for (const other of this.all) if (other !== one && distance(other.at, next) < 1.3) next = at(other.at, angleTo(other.at, next), 1.3);
      one.at = this.ground.keep(next, one.size);
    }
  }

  draw(layer: Layer, pen: Pen) {
    const { mesh, lens, time, up, dim } = pen;
    this.all.forEach(({ at: spot, angle, awake, size, hop }, i) => {
      const z = 0.4 + 1.6 * Math.sin(hop * Math.PI);
      const alpha = dim(spot);
      if (layer === "shadows") castBall(pen, spot, size);
      if (layer === "warm") glow(mesh, lens, at(spot, angle, size), 0, 1.9, [255, 140, 40], 0.7 * awake * up * alpha);
      if (layer !== "near") return;
      const wobble = 0.05 * Math.sin(time * 9 + i) * awake;
      const [r, ink] = [size * up, { own: 0.18 + 0.2 * awake, alpha }];
      put(mesh, lens, "gourd", spot, z * 0.4, r * 1.06, wobble, [158, 66, 14], ink);
      put(mesh, lens, "gourd", spot, z, r, wobble, [226, 110, 28], ink);
      put(mesh, lens, "gourd", spot, z + 0.05, r * 0.72, wobble, [244, 138, 46], ink);
      const back = at(spot, angle + Math.PI, r * 0.42);
      put(mesh, lens, "square", back, z + 0.3, r * 0.13, 0.4, [86, 112, 46], ink);
      const face = mix([92, 38, 8], [255, 222, 110], awake);
      for (const side of [-1, 1]) put(mesh, lens, "flag", at(at(spot, angle, r * 0.24), angle + (side * Math.PI) / 2, r * 0.34), z + 0.1, r * 0.2, angle + Math.PI / 2, face, { alpha });
      for (let tooth = -2; tooth < 3; tooth++) put(mesh, lens, tooth % 2 ? "square" : "lozenge", at(spot, angle + tooth * 0.27, r * (0.72 - Math.abs(tooth) * 0.02)), z + 0.08, r * 0.12, angle + tooth * 0.27, face, { alpha });
    });
  }
}

/** Thanksgiving: a squirrel wants the acorns that are under the leaves. */
class Acorns extends Game {
  private stump: Point | undefined = this.ground.places(1, 0.8)[0];
  private acorns = this.ground.places(7, 0.6).map((spot) => ({ at: spot, state: "hidden" as "hidden" | "found" | "home" }));
  private squirrel: Point = this.stump ?? [0, 0];
  private angle = 0;
  private carries = -1;
  private speed = 0;
  /** It takes the short way, over the tops of the letters. */
  private high = 0;

  constructor(ground: Ground) {
    super(ground);
    this.cover();
  }

  private cover() {
    const colours = c("#c8531f", "#e08a2a", "#a33a22", "#d9a92f", "#8f6a35");
    for (const { at: spot } of this.acorns) {
      for (let i = 0; i < 12; i++) {
        const [x, y] = at(spot, i * 2.4, 0.13 * Math.sqrt(i));
        this.ground.litter.leaves.push({ motif: "leaf", colour: colours[i % 5], x, y, z: 0, vx: 0, vy: 0, size: 0.27, angle: i * 1.9 });
      }
    }
  }

  props(): Prop[] {
    return this.stump ? [{ solids: props.stump(), at: this.stump, radius: 0.55 }] : [];
  }

  step({ dt, time }: World) {
    const { leaves } = this.ground.litter;
    for (const acorn of this.acorns) {
      if (acorn.state !== "hidden") continue;
      const covered = leaves.reduce((n, { x, y }) => n + (Math.abs(x - acorn.at[0]) < 0.3 && Math.abs(y - acorn.at[1]) < 0.3 ? 1 : 0), 0);
      if (covered > 1) continue;
      acorn.state = "found";
      this.ground.bits.burst(acorn.at, ["spark"], c("#ffe9ad", "#ffd76a"), { count: 8, far: 1.4, size: 0.12, life: 1 });
    }
    const home = this.stump ?? [0, 0];
    const next = this.acorns.findIndex(({ state }) => state === "found");
    const goal = this.carries >= 0 || next < 0 ? at(home, 1.2, 0.95) : this.acorns[next].at;
    const d = distance(this.squirrel, goal);
    // It runs, stops, looks around, and runs on.
    const goes = Math.sin(time * 4.2) > -0.55 || this.carries >= 0;
    this.speed = ease(this.speed, goes && d > 0.1 ? 9 : 0, 10, dt);
    this.high = ease(this.high, this.ground.isAtLetter(this.squirrel) ? 2.9 : 0, 9, dt);
    if (d > 0.1) {
      this.angle = turnTo(this.angle, angleTo(this.squirrel, goal), 1 - Math.exp(-dt * 12));
      this.squirrel = walk(this.squirrel, goal, this.speed * dt);
    }
    if (this.carries < 0 && next >= 0 && d < 0.35) this.carries = next;
    else if (this.carries >= 0 && d < 0.5) {
      this.acorns[this.carries].state = "home";
      this.carries = -1;
      if (this.acorns.every(({ state }) => state === "home")) {
        this.ground.bits.burst(home, ["leaf"], c("#c8531f", "#e08a2a", "#d9a92f"), { count: 80, far: 8, size: 0.26, life: 4 });
        this.acorns.forEach((acorn) => (acorn.state = "hidden"));
        this.cover();
      }
    }
  }

  private acorn({ mesh, lens, up }: Pen, spot: Point, z: number) {
    put(mesh, lens, "egg", spot, z, 0.19 * up, 0, [196, 122, 48], LIT, 1.05);
    put(mesh, lens, "round", [spot[0], spot[1] - 0.09], z + 0.03, 0.15 * up, 0, [104, 66, 34], LIT);
    put(mesh, lens, "dot", [spot[0], spot[1] - 0.13], z + 0.05, 0.035 * up, 0, [66, 40, 20], LIT);
  }

  draw(layer: Layer, pen: Pen) {
    const { mesh, lens, time, up, lamp } = pen;
    if (layer === "shadows") cast(pen, "round", this.squirrel, 0.3 + this.high, 0.26);
    if (layer === "near") for (const { at: spot, state } of this.acorns) if (state === "found") this.acorn(pen, spot, 0.1);
    if (layer === (this.high > 0.4 ? "air" : "near")) {
      const z = this.high;
      const { angle, squirrel } = this;
      const tail = angle + Math.PI + 0.35 * Math.sin(time * 6);
      put(mesh, lens, "egg", at(squirrel, tail, 0.46), z + 0.34, 0.36 * up, tail - Math.PI / 2, [150, 74, 32], LIT, 0.85);
      put(mesh, lens, "egg", at(squirrel, tail, 0.5), z + 0.4, 0.24 * up, tail - Math.PI / 2, [196, 112, 56], LIT, 0.8);
      ball(mesh, lens, squirrel, z + 0.3, 0.25 * up, lamp, [206, 118, 58], [148, 74, 32]);
      const head = at(squirrel, angle, 0.29);
      for (const side of [-1, 1]) put(mesh, lens, "dot", at(head, angle + side * 2.1, 0.13), z + 0.5, 0.055 * up, 0, [148, 74, 32], LIT);
      put(mesh, lens, "egg", head, z + 0.48, 0.17 * up, angle + Math.PI / 2, [212, 126, 64], LIT);
      for (const side of [-1, 1]) put(mesh, lens, "dot", at(head, angle + side * 0.8, 0.1), z + 0.52, 0.026 * up, 0, BLACK);
      if (this.carries >= 0) this.acorn(pen, at(head, angle, 0.2), z + 0.5);
    }
    if (layer === "air" && this.stump) {
      this.acorns.filter(({ state }) => state === "home").forEach((_, i) => this.acorn(pen, at(this.stump!, i * 2.4, 0.13 * Math.sqrt(i)), 0.62));
    }
  }
}

/** Hanukkah: a dreidel to spin, with the real rules, and one more candle every night. */
class Dreidel extends Game {
  private readonly nights: number;
  private stand: Point | undefined = this.ground.places(1, 2)[0];
  private wide = 1.6;
  private spot: Point;
  private spin = 0;
  private angle = 0.3;
  private wander: Point = [0, 0];
  private side = 1;
  private pot = 8;
  private won = 4;

  constructor(ground: Ground, day: number) {
    super(ground);
    this.nights = Math.min(8, day + 1);
    if (!this.stand) {
      this.stand = ground.places(1, 1.2)[0];
      this.wide = 0.9;
    }
    this.spot = ground.openPlaces(1, 1.3)[0] ?? ground.openPlaces(1, 0.8)[0] ?? [-2.6, 0];
  }

  props(): Prop[] {
    return this.stand ? [{ solids: props.candlestick(this.wide), at: this.stand, radius: 0.7, tall: true }] : [];
  }

  click(from: Point) {
    if (distance(from, this.spot) > 2 || this.spin) return false;
    this.spin = 2.6;
    return true;
  }

  step({ dt, time }: World) {
    if (!this.spin) return;
    this.spin = Math.max(0, this.spin - dt);
    this.angle += dt * (3 + this.spin * 9);
    this.wander = [Math.cos(time * 3) * 0.3 * Math.min(1, this.spin), Math.sin(time * 4) * 0.3 * Math.min(1, this.spin)];
    if (this.spin) return;
    this.side = Math.floor(between(0, 4));
    this.angle = between(-0.35, 0.35);
    // Nun: nothing. Gimel: everything. He: half. Shin: one goes in.
    if (this.side === 1) {
      this.won += this.pot;
      this.pot = 8;
      this.ground.bits.burst(this.spot, ["round"], c("#ffd76a", "#ffe9ad", "#f4b63f"), { count: 40, size: 0.13 });
    } else if (this.side === 2) {
      this.won += Math.ceil(this.pot / 2);
      this.pot = Math.max(2, Math.floor(this.pot / 2));
    } else if (this.side === 3 && this.won > 0) {
      this.won--;
      this.pot++;
    }
    this.won = Math.min(30, this.won);
  }

  /** The four letters as strokes: nun, gimel, he and shin. */
  private static readonly LETTERS: readonly (readonly [Point, Point])[][] = [
    [[[-0.02, -0.3], [0.14, -0.3]], [[0.12, -0.32], [0.12, 0.3]], [[0.14, 0.3], [-0.2, 0.3]]],
    [[[-0.08, -0.3], [0.1, -0.3]], [[0.08, -0.32], [0.12, 0.32]], [[0.1, 0.1], [-0.18, 0.32]]],
    [[[-0.24, -0.3], [0.24, -0.3]], [[0.2, -0.32], [0.2, 0.32]], [[-0.18, -0.06], [-0.18, 0.32]]],
    [[[-0.26, -0.32], [-0.2, 0.28]], [[0.26, -0.32], [0.2, 0.28]], [[0.02, -0.32], [-0.06, 0.28]], [[-0.24, 0.28], [0.22, 0.28]]],
  ];

  private coin({ mesh, lens, up }: Pen, spot: Point, z: number) {
    put(mesh, lens, "round", spot, z, 0.16 * up, 0, [190, 134, 36], { own: 0.25 });
    put(mesh, lens, "round", spot, z + 0.02, 0.13 * up, 0, [255, 212, 104], { own: 0.25 });
  }

  draw(layer: Layer, pen: Pen) {
    const { mesh, lens, up } = pen;
    if (this.stand) {
      for (let i = 0; i < 9; i++) {
        const helper = i === 4;
        // The first candle is on the right, and every night one more joins it.
        const place = i < 4 ? 8 - i : 9 - i;
        if (!helper && place > this.nights) continue;
        const spot: Point = [this.stand[0] + (i - 4) * (this.wide / 4), this.stand[1]];
        const z = helper ? 1.3 : 0.9;
        if (layer === "warm") glow(mesh, lens, spot, 0, 3, [255, 176, 84], 0.26 * up);
        if (layer === "air") flame(pen, [spot[0], spot[1] - 0.05], z, 0.15, i);
        if (layer === "sparks") glow(mesh, lens, spot, z, 0.75, [255, 200, 110], 0.5 * up);
      }
    }
    const here: Point = [this.spot[0] + this.wander[0], this.spot[1] + this.wander[1]];
    if (layer === "shadows") cast(pen, "square", here, 0.6, 0.42, this.angle);
    if (layer === "warm") glow(mesh, lens, this.spot, 0, 2.6, [140, 176, 255], 0.35 * up);
    if (layer !== "near") return;
    for (let i = 0; i < Math.min(this.pot, 18); i++) this.coin(pen, at(this.spot, i * 0.62 + 0.4, 0.98 + 0.13 * (i % 2)), 0.04);
    for (let i = 0; i < this.won; i++) this.coin(pen, [this.spot[0] - 0.55 + (i % 8) * 0.16, this.spot[1] + 1.5 + Math.floor(i / 8) * 0.24], 0.04 + (i % 8) * 0.01);
    const ink = { own: 0.3 };
    if (this.spin) {
      // Standing on its tip, seen from above, with the other sides as a blur.
      put(mesh, lens, "round", here, 0.5, 0.52 * up, 0, [96, 140, 236], { ...ink, alpha: 0.45 });
      for (const turn of [0, 0.5, 1]) put(mesh, lens, "square", here, 0.62, 0.42 * up, this.angle + turn, [62, 106, 214], { ...ink, alpha: 0.5 });
      put(mesh, lens, "round", here, 1, 0.13 * up, 0, WHITE, ink);
      return;
    }
    const turn = this.angle;
    const on = ([x, y]: Point): Point => [here[0] + x * Math.cos(turn) - y * Math.sin(turn), here[1] + x * Math.sin(turn) + y * Math.cos(turn)];
    line(mesh, lens, on([0, -0.42]), 0.3, on([0, -0.86]), 0.3, 0.14, [214, 224, 246], ink);
    put(mesh, lens, "flag", on([0, 0.62]), 0.25, 0.42 * up, turn, [44, 80, 176], ink);
    put(mesh, lens, "square", here, 0.3, 0.55 * up, turn, [44, 80, 176], ink);
    put(mesh, lens, "square", here, 0.55, 0.5 * up, turn, [84, 130, 232], ink);
    for (const [a, b] of Dreidel.LETTERS[this.side]) line(mesh, lens, on(a), 0.58, on(b), 0.58, 0.085, [255, 232, 160]);
  }
}

/** Christmas: push a snowball with the lamp until it is large, then roll it into the next one. Three of them wake up. */
class Snowman extends Game {
  private balls: { at: Point; speed: Point; size: number; roll: number }[] = [];
  private tracks: { at: Point; size: number; age: number }[] = [];
  private man: { at: Point; sizes: number[]; angle: number; since: number; wave: number; hits: number } | null = null;
  private tree: Point | undefined = this.ground.places(1, 1.95)[0];
  private gifts = this.ground.places(4, 0.55, this.tree);
  private starts: Point[] = [];

  constructor(ground: Ground) {
    super(ground);
    this.starts = ground.openPlaces(3, 0.95);
    if (this.starts.length < 3) this.starts = [...this.starts, ...ground.places(3 - this.starts.length, 0.6)];
    this.again();
  }

  private again() {
    this.man = null;
    this.balls = this.starts.map((spot) => ({ at: spot, speed: [0, 0], size: 0.36, roll: 0 }));
  }

  props(): Prop[] {
    const wraps = [["#c8202f", "#ffffff"], ["#2f6b4a", "#ffd24a"], ["#f3f4f7", "#c8202f"], ["#3d63c9", "#ffffff"]];
    const gifts = this.gifts.map((spot, i): Prop => ({ solids: props.gift(wraps[i][0], wraps[i][1], 0.8 + (i % 2) * 0.25), at: spot, turn: i * 0.9, radius: 0.35 }));
    return this.tree ? [...gifts, { solids: props.tree(), at: this.tree, radius: 1.3, tall: true }] : gifts;
  }

  /** A click is a push, which also works with a finger. */
  click(from: Point, { time }: World) {
    if (this.man && distance(from, this.man.at) < 1.6) {
      this.man.wave = time + 2.2;
      this.ground.bits.burst(this.man.at, ["round"], [WHITE, [226, 238, 250]], { count: 22, size: 0.14, z: 1.6 });
      // Too many snowballs, and there is nothing left of it.
      if (++this.man.hits < 6) return true;
      this.ground.bits.burst(this.man.at, ["round"], [WHITE, [226, 238, 250]], { count: 90, size: 0.24, far: 6, z: 1 });
      this.again();
      return true;
    }
    for (const one of this.balls) {
      const d = distance(from, one.at);
      if (d > 2.6) continue;
      const away = d < 0.05 ? between(0, TURN) : angleTo(from, one.at);
      one.speed = [one.speed[0] + Math.cos(away) * 6.5, one.speed[1] + Math.sin(away) * 6.5];
    }
    this.ground.bits.burst(from, ["round"], [WHITE, [226, 238, 250]], { count: 14, size: 0.1, far: 2.6, life: 1.4 });
    return true;
  }

  step({ dt, lamp, wind, time }: World) {
    for (const one of this.balls) {
      const d = distance(lamp, one.at);
      const touch = one.size + 0.75;
      if (d < touch && Math.hypot(...wind) > 0.4) {
        const away = angleTo(lamp, one.at);
        const push = (1 - d / touch) * 46 * dt;
        one.speed = [one.speed[0] + Math.cos(away) * push, one.speed[1] + Math.sin(away) * push];
      }
      const slower = Math.exp(-1.9 * dt);
      one.speed = [one.speed[0] * slower, one.speed[1] * slower];
      const speed = Math.hypot(...one.speed);
      if (speed < 0.05) continue;
      const wish: Point = [one.at[0] + one.speed[0] * dt, one.at[1] + one.speed[1] * dt];
      const next = this.ground.keep(wish, one.size + 0.05);
      // It bounces off the walls a little.
      if (distance(next, wish) > 0.001) one.speed = [(next[0] - one.at[0]) / Math.max(dt, 0.001) * 0.6, (next[1] - one.at[1]) / Math.max(dt, 0.001) * 0.6];
      const way = Math.min(distance(next, one.at), 0.5);
      one.size = Math.min(1, one.size + way * 0.03);
      one.roll += way;
      if (one.roll > 0.22) {
        one.roll = 0;
        this.tracks.push({ at: one.at, size: one.size * 0.8, age: 0 });
      }
      one.at = next;
    }
    for (const track of this.tracks) track.age += dt;
    this.tracks = this.tracks.filter(({ age }) => age < 16).slice(-160);
    for (let i = 0; i < this.balls.length; i++) {
      for (let n = i + 1; n < this.balls.length; n++) this.meet(i, n, time);
    }
    const { man } = this;
    if (!man) return;
    man.angle = turnTo(man.angle, angleTo(man.at, lamp), 1 - Math.exp(-dt * 5));
    // The last ball joins the two that already stand on each other.
    const last = this.balls[0];
    if (last && distance(last.at, man.at) < last.size + man.sizes[0]) this.stack(last, time);
  }

  private meet(i: number, n: number, time: number) {
    const [a, b] = [this.balls[i], this.balls[n]];
    if (!a || !b || distance(a.at, b.at) > a.size + b.size) return;
    if (Math.min(a.size, b.size) < 0.42) {
      // Too small to stand on each other, so they only bump.
      const away = angleTo(a.at, b.at);
      b.speed = [Math.cos(away) * 2, Math.sin(away) * 2];
      a.speed = [-Math.cos(away) * 2, -Math.sin(away) * 2];
      return;
    }
    const [large, small] = a.size > b.size ? [a, b] : [b, a];
    this.balls = this.balls.filter((one) => one !== large && one !== small);
    this.man = { at: large.at, sizes: [large.size], angle: Math.PI / 2, since: 0, wave: 0, hits: 0 };
    this.stack(small, time);
  }

  private stack(one: { at: Point; size: number }, time: number) {
    const man = this.man!;
    this.balls = this.balls.filter((other) => other !== one);
    man.sizes = [...man.sizes, one.size].sort((a, b) => b - a);
    this.ground.bits.burst(man.at, ["round", "flake"], [WHITE], { count: 26, size: 0.15, z: 1 });
    if (man.sizes.length < 3) return;
    man.since = Math.max(0.001, time);
    man.wave = time + 3;
    this.ground.bits.burst(man.at, ["flake", "round"], [WHITE, [255, 210, 74], [200, 32, 47]], { count: 70, size: 0.2, far: 7, z: 2 });
  }

  draw(layer: Layer, pen: Pen) {
    const { mesh, lens, lamp, time, up, dim, night } = pen;
    const [light, shade] = [mix(WHITE, [150, 166, 214], night * 0.6), mix([186, 204, 230], [64, 78, 134], night * 0.7)];
    if (layer === "flat") {
      for (const { at: spot, size, age } of this.tracks) put(mesh, lens, "round", spot, 0, size, 0, [226, 235, 246], { own: 0, alpha: 0.5 * clamp((16 - age) / 5) * up * dim(spot) });
    }
    if (layer === "shadows") {
      for (const { at: spot, size } of this.balls) castBall(pen, spot, size);
      this.man?.sizes.forEach((size, i) => cast(pen, "round", this.man!.at, size + i * 0.9, size));
    }
    if (layer === "near") for (const { at: spot, size } of this.balls) ball(mesh, lens, spot, size, size * up, lamp, light, shade);
    if (layer === "air" && this.tree) this.dressTree(pen, this.tree);
    if (layer !== "near" || !this.man) return;
    const { at: spot, sizes, angle, since, wave } = this.man;
    const awake = since ? smooth((time - since) * 1.5) : 0;
    if (awake) {
      for (const side of [-1, 1]) {
        const swing = wave > time ? 0.5 * Math.sin(time * 9) : 0.05 * Math.sin(time * 2);
        const shoulder = at(spot, angle + side * 1.57, sizes[1] * 0.8);
        const hand = at(shoulder, angle + side * (1.15 + (side > 0 ? swing : 0)), 0.85 * awake);
        line(mesh, lens, shoulder, 1.4, hand, 1.7, 0.07, [98, 64, 38], LIT);
        for (const finger of [-0.5, 0.5]) line(mesh, lens, hand, 1.7, at(hand, angle + side * 1.15 + finger, 0.2), 1.75, 0.05, [98, 64, 38], LIT);
      }
    }
    let z = 0;
    const tops = sizes.map((size) => {
      z += size * 0.8;
      return z;
    });
    sizes.forEach((size, i) => {
      ball(mesh, lens, spot, tops[i], size * up, lamp, light, shade);
      // A scarf between the body and the head.
      if (i === 1 && awake) {
        put(mesh, lens, "round", spot, tops[1] + 0.3, sizes[2] * 1.16 * awake * up, 0, [184, 28, 44], LIT);
        put(mesh, lens, "strip", at(spot, angle + 1.9, sizes[2] * 1.35), tops[1] + 0.3, 0.3 * awake, angle + 1.9, [200, 32, 47], LIT, 1);
      }
    });
    if (!awake) return;
    const [r, top] = [sizes[2] * up, tops[2] + 0.3];
    for (const side of [-1, 1]) put(mesh, lens, "dot", at(spot, angle + side * 0.42, r * 0.74), top, r * 0.13, 0, BLACK);
    const nose = at(spot, angle, r * 0.95);
    put(mesh, lens, "flag", nose, top + 0.1, r * 0.3 * awake, angle - Math.PI / 2, [240, 128, 36], { own: 0.2 }, 0.45);
    const hat = at(spot, angle + Math.PI, r * 0.22);
    put(mesh, lens, "round", hat, top + 0.1, r * 0.78 * awake, 0, [34, 36, 50], LIT);
    put(mesh, lens, "round", hat, top + 0.2, r * 0.56 * awake, 0, [200, 32, 47], LIT);
    put(mesh, lens, "round", hat, top + 0.5, r * 0.52 * awake, 0, [52, 55, 72], LIT);
  }

  private dressTree({ mesh, lens, time, up }: Pen, tree: Point) {
    const colours = c("#ff4b4b", "#ffd24a", "#4f9bff", "#ffffff");
    for (let i = 0; i < 30; i++) {
      const t = i / 30;
      const spot = at(tree, i * 1.9, lerp(1.6, 0.3, t));
      const z = lerp(0.5, 1.9, t);
      const on = 0.65 + 0.35 * Math.sin(time * 2.4 + i * 2.1);
      put(mesh, lens, "dot", spot, z, 0.09 * up, 0, mix(colours[i % 4], WHITE, 0.3 * on), { alpha: up });
    }
    put(mesh, lens, "star", tree, 2.25, 0.42 * up, 0, [226, 158, 30]);
    put(mesh, lens, "star", tree, 2.3, 0.34 * up, 0, [255, 216, 92]);
  }
}

type MakeGame = new (ground: Ground, day: number) => Game;

/** June has none, and stays as it always is. */
export const GAMES: Partial<Record<FestivalId, MakeGame>> = {
  "new-year": WriteTheYear,
  "lunar-new-year": Dragon,
  "mardi-gras": Beads,
  "valentines-day": Hearts,
  "st-patricks-day": LuckyClover,
  easter: Eggs,
  "april-fools": Crooked,
  "earth-day": Garden,
  "cinco-de-mayo": Pinata,
  "mothers-day": Vase,
  "fathers-day": Kites,
  solstice: Sunflowers,
  "fourth-of-july": Finale,
  oktoberfest: Tables,
  diwali: Diyas,
  halloween: Pumpkins,
  "day-of-the-dead": Butterflies,
  "guy-fawkes": Bonfire,
  thanksgiving: Acorns,
  hanukkah: Dreidel,
  christmas: Snowman,
};

/** The strings of beads somebody has caught. */
export const beadsOf = (game: Game | null, person: Person) => (game instanceof Beads ? (game.worn.get(person) ?? 0) : 0);
