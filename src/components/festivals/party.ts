import type { Today } from "@/data/festivals";
import { mix } from "../rooms/colour";
import type { Area, Person } from "../rooms/crowd";
import { alongWalls, beside, placer, SHOULDERS, stand, wallOf, LEAN, type Lens, type PlacedRoom, type Scene, type Standing, type Walker } from "../rooms/engine";
import { clamp, contains, distance, lerp, normal, smooth, TURN, type Point, type Shape } from "../rooms/geometry";
import type { Mesh, Part } from "../rooms/paint";
import { boundsOf, NAME, ROOM_IDS } from "../rooms/letters";
import { getRoomState, type RoomState } from "../rooms/state";
import { addBeads, addHat, addHeld, handOf } from "./clothes";
import { beadsOf, GAMES, Hearts, Kites, Tables, Vase } from "./games";
import { at, between, Bits, cast, LAYERS, Litter, type Game, type Ground, type Layer, type Pen, type Prop, type World } from "./kit";
import { dice, glow, line, put } from "./motifs";
import { THEMES, type Held, type Theme } from "./themes";

/** The ground around the name, as the first screen shows it. */
export interface Surroundings {
  /** What is on the screen. */
  view: Area;
  /** Where people walk. That's a little more. */
  area: Area;
  texts: readonly Area[];
  walls: Shape[];
}

const inArea = ({ left, right, top, bottom }: Area, [x, y]: Point, more = 0) => x > left - more && x < right + more && y > top - more && y < bottom + more;

/** Where a click opens a project. */
const LETTERS = ROOM_IDS.map((id): Area => {
  const { middle, width: w, height: h } = boundsOf(id, getRoomState());
  const [x, y] = [NAME.at[id][0] + middle[0], NAME.at[id][1] + middle[1]];
  // The tops of the walls are nearer to the camera, so they reach further out.
  const more = 1.4;
  return { left: x - w / 2 - more, right: x + w / 2 + more, top: y - h / 2 - more * 0.7, bottom: y + h / 2 + more * 0.7 };
});

/** How far a place is from the nearest wall, and the way out. Below zero it is inside. */
function nearestWall(walls: readonly Shape[], spot: Point): { gap: number; out: Point } {
  let gap = Infinity;
  let out: Point = [1, 0];
  for (const wall of walls) {
    const inside = contains(wall, spot);
    let near = Infinity;
    let way: Point = [1, 0];
    let a = wall[wall.length - 1];
    for (const b of wall) {
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const t = clamp(((spot[0] - a[0]) * dx + (spot[1] - a[1]) * dy) / (dx * dx + dy * dy || 1));
      const foot: Point = [a[0] + dx * t, a[1] + dy * t];
      const d = distance(foot, spot);
      if (d < near) {
        near = d;
        way = d < 0.001 ? normal(a, b) : inside ? [(foot[0] - spot[0]) / d, (foot[1] - spot[1]) / d] : [(spot[0] - foot[0]) / d, (spot[1] - foot[1]) / d];
      }
      a = b;
    }
    if (inside) return { gap: -near, out: way };
    if (near < gap) [gap, out] = [near, way];
  }
  return { gap, out };
}

/** Everything that is different on a festival. */
export class Party implements Ground {
  readonly theme: Theme;
  readonly bits = new Bits();
  readonly litter = new Litter();
  view: Area = { left: -20, top: -12, right: 16, bottom: 12 };
  /** Goes up when something that stands on the ground has changed. */
  version = 0;
  /** What people can't walk through. */
  obstacles: Shape[] = [];
  /** Where text covers the ground right now. */
  covered: readonly Area[] = [];
  /** With less motion nothing falls and nothing flies. */
  calm = false;

  private game: Game | null = null;
  private around: Surroundings | null = null;
  private key = "";
  private taken: { at: Point; radius: number }[] = [];
  private spots: Point[] = [];
  private props_: readonly Prop[] = [];
  private standing = new WeakMap<Prop, Standing[][]>();
  private walkers: Walker[] = [];
  private last: Point | null = null;
  private wind: Point = [0, 0];
  private world: World | null = null;
  private nextRocket = 1.2;
  private readonly bats = Array.from({ length: 9 }, (_, i) => ({ seed: i * 1.7, far: 3 + (i % 4) * 2.4 }));

  constructor(private readonly today: Today) {
    this.theme = THEMES[today.festival.id];
    this.litter.loose = this.theme.litter?.loose ?? false;
  }

  /* Places on the ground */

  /** Looks at the ground again after the page has changed. Things stay where they are when nothing about it is new. */
  settle(around: Surroundings) {
    const key = [around.view, ...around.texts].map(({ left, right, top, bottom }) => [left, right, top, bottom].map((n) => n.toFixed(1))).join();
    if (key === this.key) return;
    this.key = key;
    this.around = around;
    this.view = around.view;
    this.taken = [];
    this.spots = [];
    const random = dice(11);
    const { left, right, top, bottom } = around.view;
    for (let y = top + 0.5; y < bottom; y += 0.55) for (let x = left + 0.5; x < right; x += 0.55) this.spots.push([x + (random() - 0.5) * 0.4, y + (random() - 0.5) * 0.4]);
    this.spots = this.spots.map((spot) => [random(), spot] as const).sort((a, b) => a[0] - b[0]).map(([, spot]) => spot);
    this.scatter();
    const make = GAMES[this.today.festival.id];
    this.game = make ? new make(this, this.today.day) : null;
    this.changed();
  }

  private scatter() {
    const { litter } = this.theme;
    this.litter.leaves = [];
    if (!litter || !this.around) return;
    const random = dice(5);
    const { left, right, top, bottom } = this.around.area;
    const count = Math.min(litter.count, ((right - left) * (bottom - top)) / 3);
    for (let i = 0, tries = 0; i < count && tries < count * 4; tries++) {
      const spot: Point = [lerp(left, right, random()), lerp(top, bottom, random())];
      if (nearestWall(this.around.walls, spot).gap < litter.size) continue;
      i++;
      this.litter.leaves.push({
        motif: litter.motif, colour: litter.colours[i % litter.colours.length], x: spot[0], y: spot[1], z: 0, vx: 0, vy: 0, size: litter.size * lerp(0.7, 1.2, random()), angle: random() * TURN,
      });
    }
  }

  isFree(spot: Point, radius: number) {
    const { around } = this;
    if (!around || !inArea(around.view, spot, -radius) || around.texts.some((text) => inArea(text, spot, radius))) return false;
    return nearestWall(around.walls, spot).gap > radius + 0.1 && this.taken.every((other) => distance(other.at, spot) > other.radius + radius + 0.2);
  }

  isAtLetter(spot: Point) {
    return nearestWall(this.around?.walls ?? [], spot).gap < 0.35;
  }

  isOpen(spot: Point) {
    return !LETTERS.some((letter) => inArea(letter, spot, 0.3)) && !this.around?.texts.some((text) => inArea(text, spot, 0.5));
  }

  openPlaces(count: number, radius: number) {
    return this.find(count, radius, this.spots.filter((spot) => this.isOpen(spot)));
  }

  places(count: number, radius: number, near?: Point) {
    return this.find(count, radius, near ? [...this.spots].sort((a, b) => distance(a, near) - distance(b, near)) : this.spots);
  }

  private find(count: number, radius: number, spots: readonly Point[]) {
    const found: Point[] = [];
    for (const spot of spots) {
      if (found.length === count) break;
      if (!this.isFree(spot, radius)) continue;
      found.push(spot);
      this.taken.push({ at: spot, radius });
    }
    return found;
  }

  keep(spot: Point, radius: number): Point {
    const { around } = this;
    if (!around) return spot;
    let [x, y] = spot;
    for (const { at: other, radius: size } of this.props_) {
      const d = distance(other, [x, y]);
      if (d >= size + radius || d < 0.001) continue;
      x = other[0] + ((x - other[0]) / d) * (size + radius);
      y = other[1] + ((y - other[1]) / d) * (size + radius);
    }
    const { gap, out } = nearestWall(around.walls, [x, y]);
    if (gap < radius) [x, y] = [x + out[0] * (radius - gap), y + out[1] * (radius - gap)];
    const { left, right, top, bottom } = around.view;
    return [clamp(x, left + radius, right - radius), clamp(y, top + radius, bottom - radius)];
  }

  changed() {
    this.version++;
    this.props_ = this.game?.props() ?? [];
    this.obstacles = this.props_.filter(({ radius }) => radius > 0.5).map((prop) => prop.solids[0].rough.map(placer({ at: prop.at, turn: prop.turn ?? 0 })));
  }

  /* What happens */

  /** The turn of a letter, on the day when they don't stand straight. */
  turnOf(letter: number) {
    return this.game?.turns?.[letter] ?? 0;
  }

  point(letter: number) {
    this.game?.point?.(letter);
  }

  step(dt: number, time: number, lamp: Point, people: readonly Person[], whole: boolean) {
    if (this.last && dt > 0) {
      const moved: Point = [(lamp[0] - this.last[0]) / dt, (lamp[1] - this.last[1]) / dt];
      // Scrolling moves the ground under the lamp. That is no wind.
      const real = Math.hypot(...moved) < 90 && whole;
      this.wind = [lerp(this.wind[0], real ? moved[0] : 0, 0.35), lerp(this.wind[1], real ? moved[1] : 0, 0.35)];
    }
    this.last = lamp;
    const world: World = { dt, time, lamp, wind: this.wind, people, whole };
    this.world = world;
    this.bits.step(dt);
    this.litter.step(world);
    this.game?.step?.(world);
    if (!this.theme.sky || !whole || (this.nextRocket -= dt) > 0) return;
    this.nextRocket = between(1.8, 4.2);
    const { left, right, top, bottom } = this.view;
    const to: Point = [between(left + 2, right - 2), between(top + 2, bottom - 2)];
    this.bits.rocket([to[0] + between(-2, 2), bottom + 1], this.theme.burst.colours, { to, size: between(2, 3.4) });
  }

  /** Something flies up where somebody clicks. True when people don't need to run away from it. */
  click(atHeight: (z: number) => Point) {
    if (this.calm || !this.world) return false;
    const spot = atHeight(0);
    if (this.game?.click?.(spot, this.world, atHeight)) return true;
    const { motifs, colours, firework } = this.theme.burst;
    if (firework) this.bits.rocket(spot, colours);
    else if (GAMES[this.today.festival.id]) this.bits.burst(spot, motifs, colours);
    return firework ?? this.game instanceof Tables;
  }

  /* What it looks like */

  /** Things that stand on the ground, for the part of the picture that doesn't change all the time. */
  props(rooms: readonly PlacedRoom[], few: boolean): { things: Standing[]; up: number; tall: boolean }[] {
    const up = rooms.length ? smooth(Math.max(...rooms.map((room) => room.up))) : 0;
    if (up < 0.02) return [];
    return this.props_.map((prop) => {
      let looks = this.standing.get(prop);
      if (!looks) this.standing.set(prop, (looks = []));
      const things = (looks[few ? 1 : 0] ??= prop.solids.map((solid) => stand(solid, placer({ at: prop.at, turn: prop.turn ?? 0 }), few)));
      return { things, up, tall: prop.tall ?? false };
    });
  }

  private heldBy({ person }: Walker): Held | null {
    const { held } = this.theme;
    if (!held) return null;
    const { game } = this;
    if (game instanceof Hearts) return game.isAlone(person) ? "heart" : null;
    if (game instanceof Kites) return null;
    const own = (person.luck * 7.3) % 1;
    if (game instanceof Vase) return own < 0.8 && !game.hasGiven(person) ? "bouquet" : null;
    return own < 0.42 ? held[Math.floor(own * 97) % held.length] : null;
  }

  /** Hats, and things in their hands. */
  dress(mesh: Mesh, lens: Lens, walker: Walker, paint: (colour: readonly [number, number, number]) => readonly [number, number, number]) {
    if (!this.walkers.includes(walker)) this.walkers.push(walker);
    const { hats } = this.theme;
    const held = this.heldBy(walker);
    if (held) addHeld(mesh, lens, walker, paint, held, this.world?.time ?? 0);
    const beads = beadsOf(this.game, walker.person);
    if (beads) addBeads(mesh, lens, walker, paint, beads);
    if (hats) addHat(mesh, lens, walker, paint, hats[Math.floor(walker.person.luck * 41) % hats.length]);
  }

  draw(mesh: Mesh, scene: Scene): Record<Layer, Part> {
    const { lens, lampHeight, time, night, state, rooms } = scene;
    const pen: Pen = {
      mesh,
      lens,
      lamp: lens.toWorld(scene.lamp),
      lampHeight,
      time,
      night,
      up: smooth(scene.crowd),
      view: this.view,
      dim: (spot, z = 0) => {
        const seen = z ? lens.toWorld(lens.toScreen(spot, z)) : spot;
        return this.covered.some((text) => inArea(text, seen)) ? 0.16 : 1;
      },
      clear: (spot, z = 0) => {
        const [x, y] = z ? lens.toWorld(lens.toScreen(spot, z)) : spot;
        let far = 1;
        for (const { left, right, top, bottom } of this.covered) far = Math.min(far, Math.max(left - x, x - right, top - y, y - bottom) / 0.8);
        return Math.max(0, far);
      },
    };
    const parts = {} as Record<Layer, Part>;
    for (const layer of LAYERS) {
      parts[layer] = mesh.part(() => {
        this.litter.draw(layer, pen);
        if (layer === "air" || layer === "sparks") this.trim(layer, pen, rooms, state);
        if (layer === "air" || layer === "shadows") this.flags(layer, pen);
        this.lights(layer, pen);
        this.game?.draw?.(layer, pen);
        if (this.calm) return;
        if (layer === "air") this.weather(pen);
        if (this.theme.bats) this.flock(layer, pen);
        this.bits.draw(layer, pen);
      });
    }
    this.walkers = [];
    return parts;
  }

  /** Small things along the top of the walls. */
  private trim(layer: Layer, { mesh, lens, time, night }: Pen, rooms: readonly PlacedRoom[], state: RoomState) {
    const { trim } = this.theme;
    if (!trim || (layer === "sparks" && !(trim.lit && night > 0.3))) return;
    const few = lens.scale() < 16;
    const shows = showsOn(lens);
    for (const room of rooms) {
      if (room.up < 0.05) continue;
      const z = wallOf(room);
      const size = trim.size * smooth(room.up * 1.6);
      alongWalls(room, state, few, trim.gap).forEach((spot, i) => {
        if (!shows(spot, z)) return;
        const colour = trim.colours[i % trim.colours.length];
        const on = trim.lit && !this.calm ? 0.62 + 0.38 * Math.sin(time * 2.6 + i * 2.4) : 1;
        if (layer === "sparks") glow(mesh, lens, spot, z + 0.1, 0.75, colour, 0.5 * on * night * room.up);
        else if (trim.motif === "flame") {
          put(mesh, lens, "flame", spot, z + 0.05, size * (0.9 + 0.2 * on), 0.1 * Math.sin(time * 5 + i), [255, 150, 44]);
          put(mesh, lens, "flame", spot, z + 0.07, size * 0.55 * (0.9 + 0.2 * on), 0, [255, 240, 178]);
        } else {
          put(mesh, lens, trim.motif, spot, z + 0.05, size, trim.motif === "leaf" ? i * 2.4 : 0, trim.lit ? mix(colour, [255, 255, 255], 0.45 * on) : colour, trim.lit ? {} : { own: 0.25 });
          if (trim.motif === "daisy" || trim.motif === "flower") put(mesh, lens, "dot", spot, z + 0.08, size * 0.34, 0, trim.motif === "daisy" ? [150, 82, 24] : [255, 226, 128], { own: 0.25 });
        }
      });
    }
  }

  /** A string with flags between the two rows of letters. */
  private flags(layer: Layer, pen: Pen) {
    const { flags } = this.theme;
    if (!flags) return;
    const { mesh, lens, time, up, lamp, lampHeight, dim } = pen;
    // It starts next to the text.
    const beside = (this.around?.texts ?? []).filter(({ top, bottom }) => top < 1 && bottom > -1).map(({ right }) => right + 0.4);
    const [from, to] = [Math.max(this.view.left - 1, ...beside), this.view.right + 1];
    const z = 3.4;
    const count = Math.round((to - from) / 0.95);
    const line_ = (t: number): Point => [lerp(from, to, t), 0.25 * Math.sin(t * TURN * 3.5) - 0.1];
    let before = line_(0);
    for (let i = 0; i <= count; i++) {
      const spot = line_(i / count);
      const sway = this.calm ? 0 : 0.1 * Math.sin(time * 1.8 + i * 0.9);
      const hang: Point = [spot[0], spot[1] + 0.36];
      if (layer === "shadows") {
        const k = z / (lampHeight - z);
        const fall = ([x, y]: Point): Point => [x + (x - lamp[0]) * k, y + (y - lamp[1]) * k];
        if (dim(fall(spot)) < 1) {
          before = spot;
          continue;
        }
        line(mesh, lens, fall(before), 0, fall(spot), 0, 0.05, [0, 255, 0], { alpha: 0.8 });
        cast(pen, flags.motif, hang, z, 0.36, sway);
      } else {
        const alpha = up * dim(spot, z);
        line(mesh, lens, before, z, spot, z, 0.035, [240, 240, 246], { alpha });
        put(mesh, lens, flags.motif, hang, z - 0.05, 0.37, sway, flags.colours[i % flags.colours.length], { own: 0.2, alpha });
        if (flags.motif === "paper") {
          // Holes cut into the paper.
          for (const [x, y] of [[-0.17, 0], [0, -0.05], [0.17, 0], [-0.09, 0.14], [0.09, 0.14]]) put(mesh, lens, "lozenge", [hang[0] + x, hang[1] + y - 0.02], z - 0.04, 0.05, sway, [255, 246, 226], { own: 0.2, alpha: alpha * 0.85 });
        }
      }
      before = spot;
    }
  }

  /** Sparklers, lanterns, candles and balloons that people carry. */
  private lights(layer: Layer, { mesh, lens, time, night }: Pen) {
    if (layer !== "air" && layer !== "sparks" && layer !== "warm") return;
    for (const walker of this.walkers) {
      const held = this.heldBy(walker);
      if (held !== "sparkler" && held !== "candle" && held !== "lantern") continue;
      const { up, person } = walker;
      const z = SHOULDERS * LEAN * person.size * up;
      const spot = held === "candle" ? beside(walker, 0.36, 0.12) : held === "lantern" ? beside(walker, 0.58, 0.25) : handOf(walker);
      if (layer === "warm") {
        if (held !== "sparkler" && night > 0.2) glow(mesh, lens, spot, 0, 1.5, [255, 168, 80], 0.55 * night * up);
      } else if (held === "sparkler") {
        const shine = 0.8 + 0.2 * Math.sin(time * 31 + person.luck * 40);
        if (layer === "sparks") glow(mesh, lens, spot, z, 0.95 * shine, [255, 214, 140], 0.85 * up);
        else {
          for (let i = 0; i < 7; i++) {
            const angle = i * 0.9 + Math.floor(time * 14 + person.luck * 9) * 1.3;
            const far = 0.1 + 0.24 * ((i * 0.37 + time * 3.1 + person.luck) % 1);
            line(mesh, lens, at(spot, angle, far * 0.4), z, at(spot, angle, far), z, 0.022, [255, 244, 206], { alpha: up });
          }
        }
      } else if (held === "candle" && layer === "air") {
        put(mesh, lens, "flame", spot, z + 0.1, 0.085 * up, 0.15 * Math.sin(time * 7 + person.luck * 30), [255, 186, 74]);
      }
    }
  }

  /** What falls from the sky or rises from the ground. It needs no memory: everything follows from the time. */
  private weather({ mesh, lens, time, up, dim, view }: Pen) {
    const { air } = this.theme;
    if (!air) return;
    const high = 8;
    const long = high / air.speed;
    const [wide, deep] = [view.right - view.left, view.bottom - view.top];
    const count = Math.round(air.count * clamp((wide * deep) / 700, 0.35, 1.3));
    for (let i = 0; i < count; i++) {
      const own = (i * 0.61803) % 1;
      const turns = time / long + own;
      const t = turns % 1;
      const random = dice(i * 7919 + Math.floor(turns) * 104729);
      const x = view.left + random() * wide + air.sway * Math.sin(time * 0.9 + i * 1.7);
      const y = view.top + random() * deep + air.sway * 0.5 * Math.cos(time * 0.7 + i);
      const z = high * (air.way === "fall" ? 1 - t : t);
      const alpha = Math.min(1, t * 6, (1 - t) * 5) * dim([x, y], z) * up;
      const motif = air.motifs[i % air.motifs.length];
      const flat = motif === "round" || motif === "flake" || motif === "heart" || motif === "spark";
      const spin = motif === "heart" ? 0.25 * Math.sin(time + i) : time * (0.4 + own) + i;
      put(mesh, lens, motif, [x, y], z, air.size * lerp(0.7, 1.3, random()), spin, air.colours[i % air.colours.length], { alpha, own: 0.4 }, flat ? 1 : 0.3 + 0.7 * Math.abs(Math.cos(time * (1.2 + own) + i)));
    }
  }

  private flock(layer: Layer, pen: Pen) {
    if (layer !== "air" && layer !== "shadows") return;
    const { mesh, lens, time, up, dim } = pen;
    for (const { seed, far } of this.bats) {
      const t = time * 0.45 + seed;
      const spot: Point = [-1 + Math.cos(t) * far * 1.9 + Math.sin(t * 2.3) * 2, Math.sin(t * 1.1) * far + Math.cos(t * 1.7) * 1.5];
      const angle = t + Math.PI + 0.4 * Math.sin(t * 3);
      const flap = 0.45 + 0.55 * Math.abs(Math.sin(time * 11 + seed * 5));
      if (layer === "shadows") cast(pen, "bat", spot, 4, 0.5, angle, flap);
      else put(mesh, lens, "bat", spot, 4, 0.62, angle, [104, 80, 148], { own: 0.4, alpha: up * dim(spot, 4) }, flap);
    }
  }
}

/** Says whether a place shows on the screen, roughly. */
function showsOn(lens: Lens) {
  const more = 80;
  return (spot: Point, z: number) => {
    const [x, y] = lens.toScreen(spot, z);
    return x > -more && y > -400 && x < window.innerWidth + more && y < window.innerHeight + 400;
  };
}
