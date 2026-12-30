import { rgb, type Rgb } from "./colour";
import { clamp, contains, distance, lerp, normal, TURN, type Point, type Shape } from "./geometry";

/** Somebody who walks around between the letters. */
export interface Person {
  at: Point;
  /** Which way they look. */
  angle: number;
  /** How far they have walked, for the legs. */
  stride: number;
  /** How fast they go right now. */
  pace: number;
  size: number;
  /** 0 is out of sight, 1 is there. */
  shown: number;
  coat: Rgb;
  trousers: Rgb;
  hair: Rgb;
  /** Has a light with them when it's dark. */
  torch: boolean;
  /** Always the same for one person: decides what they wear on a festival. */
  luck: number;

  velocity: Point;
  goal: Point;
  speed: number;
  rest: number;
  /** Their own place in the ring around the lamp. */
  place: Point;
  curious: number;
  patience: number;
  bored: number;
  scared: number;
  stuck: number;
}

export interface Area {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface Around {
  area: Area;
  /** Outlines nobody can walk through. */
  walls: Shape[];
  lamp: Point;
  /** True where text is. People are out of sight there, and nobody stops. */
  busy: (at: Point) => boolean;
}

const COATS = ["#d3373b", "#2f7d5b", "#e9b23c", "#3d63c9", "#f3f4f7", "#e8794a", "#7a5bb5", "#2b3350", "#d98aa6"].map(rgb);
const TROUSERS = ["#232a44", "#3c4663", "#5b5147", "#1d2130"].map(rgb);
const HAIR = ["#1d1716", "#3a241a", "#6b4527", "#141318", "#a5814f"].map(rgb);

const ROOM_TO_WALK = 0.45;
const PEOPLE_PER_UNIT = 0.06;

const between = (low: number, high: number) => lerp(low, high, Math.random());
const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const somewhere = ({ left, right, top, bottom }: Area): Point => [between(left, right), between(top, bottom)];

function newPerson(at: Point): Person {
  const ring = between(0, TURN);
  const far = between(1.1, 2.7);
  return {
    at,
    angle: between(0, TURN),
    stride: between(0, TURN),
    pace: 0,
    size: between(0.92, 1.12),
    shown: 0,
    coat: pick(COATS),
    trousers: pick(TROUSERS),
    hair: pick(HAIR),
    torch: Math.random() < 0.45,
    luck: Math.random(),
    velocity: [0, 0],
    goal: at,
    speed: between(0.75, 1.35),
    rest: between(0, 2),
    place: [Math.cos(ring) * far, Math.sin(ring) * far],
    curious: between(4, 9),
    patience: between(5, 14),
    bored: 0,
    scared: 0,
    stuck: 0,
  };
}

/** The nearest place outside the wall, or null when the point is far enough away from it. */
function outside(wall: Shape, at: Point): Point | null {
  let near = Infinity;
  let spot: Point = at;
  let out: Point = [0, 0];
  let a = wall[wall.length - 1];
  for (const b of wall) {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const t = clamp(((at[0] - a[0]) * dx + (at[1] - a[1]) * dy) / (dx * dx + dy * dy || 1));
    const x = a[0] + dx * t;
    const y = a[1] + dy * t;
    const d = Math.sqrt((x - at[0]) ** 2 + (y - at[1]) ** 2);
    if (d < near) {
      near = d;
      spot = [x, y];
      out = normal(a, b);
    }
    a = b;
  }
  const inside = contains(wall, at);
  if (!inside && near >= ROOM_TO_WALK) return null;
  if (!inside && near > 0.001) out = [(at[0] - spot[0]) / near, (at[1] - spot[1]) / near];
  return [spot[0] + out[0] * ROOM_TO_WALK, spot[1] + out[1] * ROOM_TO_WALK];
}

const boxes = new WeakMap<Shape, Area>();

function boxOf(wall: Shape): Area {
  let box = boxes.get(wall);
  if (!box) {
    const [xs, ys] = [wall.map(([x]) => x), wall.map(([, y]) => y)];
    box = {
      left: Math.min(...xs) - ROOM_TO_WALK,
      right: Math.max(...xs) + ROOM_TO_WALK,
      top: Math.min(...ys) - ROOM_TO_WALK,
      bottom: Math.max(...ys) + ROOM_TO_WALK,
    };
    boxes.set(wall, box);
  }
  return box;
}

const within = ({ left, right, top, bottom }: Area, [x, y]: Point) => x > left && x < right && y > top && y < bottom;

function keepOut(walls: Shape[], at: Point): Point {
  for (const wall of walls) {
    if (within(boxOf(wall), at)) at = outside(wall, at) ?? at;
  }
  return at;
}

/** Everybody on the ground: they stroll, gather around the lamp, get bored of it, and run when they are startled. */
export class Crowd {
  people: Person[] = [];
  /** On a festival people wear other colours. */
  private coats: readonly Rgb[] = COATS;
  /** They run from the lamp instead of following it. */
  private shy = false;

  dressUp({ coats, children = 0, shy = false }: { coats?: readonly Rgb[]; children?: number; shy?: boolean }) {
    this.coats = coats ?? COATS;
    this.shy = shy;
    this.children = children;
    for (const person of this.people) this.dress(person);
  }

  /** How many of them are small, from 0 to 1. */
  private children = 0;

  private dress(person: Person): Person {
    person.coat = pick(this.coats);
    if (person.luck < this.children) person.size = 0.68;
    return person;
  }

  /** Makes sure the area has the right number of people. */
  settle(area: Area, walls: Shape[], most: number) {
    const size = (area.right - area.left) * (area.bottom - area.top);
    const count = Math.round(clamp(size * PEOPLE_PER_UNIT, 24, most));
    this.people = this.people.filter(({ at }) => within(area, at)).slice(0, count);
    while (this.people.length < count) this.people.push(this.dress(newPerson(keepOut(walls, somewhere(area)))));
  }

  startle(from: Point) {
    for (const person of this.people) {
      const d = distance(person.at, from);
      if (d > 7) continue;
      person.scared = between(0.7, 1.5);
      person.bored = between(3, 6);
      person.rest = 0;
      const away = d > 0.05 ? Math.atan2(person.at[1] - from[1], person.at[0] - from[0]) : between(0, TURN);
      const angle = away + between(-0.4, 0.4);
      person.goal = [person.at[0] + Math.cos(angle) * 9, person.at[1] + Math.sin(angle) * 9];
    }
  }

  /** Nobody walks, for visitors who asked for less motion. */
  still(busy: Around["busy"]) {
    for (const person of this.people) person.shown = busy(person.at) ? 0 : 1;
  }

  /** Where everybody is, one after the other. Everybody looks at everybody else, so this has to be quick. */
  private spots = new Float64Array(0);

  walk(dt: number, around: Around) {
    const { people } = this;
    if (this.spots.length !== people.length * 2) this.spots = new Float64Array(people.length * 2);
    const { spots } = this;
    people.forEach(({ at }, i) => spots.set(at, i * 2));
    people.forEach((person, i) => {
      this.step(person, i, dt, around);
      spots.set(person.at, i * 2);
    });
  }

  private step(person: Person, index: number, dt: number, { area, walls, lamp, busy }: Around) {
    const text = busy(person.at);
    person.shown = clamp(person.shown + (text ? -dt * 3.5 : dt * 2.5));
    person.bored = Math.max(0, person.bored - dt);
    person.scared = Math.max(0, person.scared - dt);

    const toLamp = distance(person.at, lamp);
    const follows = !person.scared && !person.bored && !text && toLamp < person.curious;
    let goal = person.goal;
    let pace = person.speed;
    if (person.scared) {
      pace = 4.4;
    } else if (follows) {
      goal = this.shy
        ? [2 * person.at[0] - lamp[0], 2 * person.at[1] - lamp[1]]
        : [lamp[0] + person.place[0], lamp[1] + person.place[1]];
      pace = distance(person.at, goal) > 1.6 ? 2.5 : 1.3;
      person.patience -= dt;
      if (person.patience < 0) {
        person.patience = between(5, 14);
        person.bored = between(8, 20);
        person.goal = keepOut(walls, somewhere(area));
      }
    }

    const far = distance(person.at, goal);
    if (!follows && far < 0.4) {
      person.rest = person.rest || between(0.2, 4);
      person.rest -= dt;
      if (person.rest <= 0) {
        person.rest = 0;
        person.goal = keepOut(walls, this.nextStop(person, area, busy));
      }
    }
    const go = far < 0.3 ? 0 : pace;
    const ease = 1 - Math.exp(-dt * 5);
    const wish = (i: 0 | 1) => (far ? ((goal[i] - person.at[i]) / far) * go : 0);
    person.velocity = [lerp(person.velocity[0], wish(0), ease), lerp(person.velocity[1], wish(1), ease)];

    let [x, y] = [person.at[0] + person.velocity[0] * dt, person.at[1] + person.velocity[1] * dt];
    const { spots } = this;
    for (let i = 0; i < spots.length; i += 2) {
      const dx = x - spots[i];
      const dy = y - spots[i + 1];
      if (dx >= 0.62 || dx <= -0.62 || dy >= 0.62 || dy <= -0.62 || i === index * 2) continue;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d >= 0.62 || d < 0.001) continue;
      const push = ((0.62 - d) / d) * Math.min(1, dt * 4);
      x += dx * push;
      y += dy * push;
    }
    const next = keepOut(walls, [x, y]);

    const moved = distance(next, person.at);
    const actual = dt > 0 ? Math.min(5, moved / dt) : 0;
    person.stuck = !follows && go > 0 && actual < go * 0.35 ? person.stuck + dt : 0;
    if (person.stuck > 0.7) {
      person.stuck = 0;
      person.goal = keepOut(walls, this.nextStop(person, area, busy));
    }
    person.pace = lerp(person.pace, actual, 1 - Math.exp(-dt * 8));
    person.stride += person.pace * dt * 4.6;

    const look =
      follows && person.pace < 0.6
        ? Math.atan2(lamp[1] - next[1], lamp[0] - next[0])
        : person.pace > 0.2
          ? Math.atan2(person.velocity[1], person.velocity[0])
          : person.angle;
    const turn = Math.atan2(Math.sin(look - person.angle), Math.cos(look - person.angle));
    person.angle += turn * (1 - Math.exp(-dt * 7));
    person.at = next;
  }

  /** Usually somewhere close by, so the streets stay busy everywhere. */
  private nextStop(person: Person, area: Area, busy: Around["busy"]): Point {
    let stop = person.at;
    for (let attempt = 0; attempt < 5; attempt++) {
      const angle = between(0, TURN);
      const far = between(3, 13);
      stop = [
        clamp(person.at[0] + Math.cos(angle) * far, area.left, area.right),
        clamp(person.at[1] + Math.sin(angle) * far, area.top, area.bottom),
      ];
      if (!busy(stop)) break;
    }
    return stop;
  }
}
