import { mix, rgb, under, type Rgb } from "./colour";
import type { Person } from "./crowd";
import { FLOORS, paintFloor, YEAR } from "./floors";
import {
  box,
  centre,
  clamp,
  crossing,
  disc,
  distance,
  inset,
  lerp,
  normal,
  rounded,
  smooth,
  triangles,
  TURN,
  type Point,
  type Shape,
} from "./geometry";
import { BALL, filmLight, ROOM_IDS, ROOMS, trackAt, type Room, type RoomId, type Solid } from "./letters";
import { Mesh, type FloorPicture, type Ink, type Painter, type Part } from "./paint";
import type { Party } from "../festivals/party";
import type { RoomState } from "./state";

/** A camera that looks straight down. Tall things lean away from the point below it. */
export class Lens {
  constructor(
    readonly x: number,
    readonly y: number,
    /** Where the point below the camera sits on the screen. */
    readonly cx: number,
    readonly cy: number,
    readonly focal: number,
    readonly height: number,
  ) {}

  scale(z = 0) {
    return this.focal / (this.height - z);
  }

  toScreen(point: Point, z = 0): Point {
    const s = this.scale(z);
    return [this.cx + (point[0] - this.x) * s, this.cy + (point[1] - this.y) * s];
  }

  toWorld(point: Point, z = 0): Point {
    const s = this.scale(z);
    return [this.x + (point[0] - this.cx) / s, this.y + (point[1] - this.cy) / s];
  }
}

export interface PlacedRoom {
  id: RoomId;
  at: Point;
  turn: number;
  /** 0 is sunk into the ground, 1 is standing. */
  up: number;
  /** Extra wall height while the pointer is on the letter. */
  lift: number;
  /** How much of its own light is on. */
  lit: number;
}

/** A heading or a picture that stands on the ground. Shapes are its top, in pixels. */
export interface Block {
  shapes: Shape[];
  /** The triangles of each shape. Without them it has no dents. */
  parts?: number[][];
  height: number;
  /** Below 1 it still has some of the ground's colour. */
  strength: number;
}

export interface Scene {
  /** Stays the same until something in the rooms, the camera or the lamp changes. */
  still: string;
  width: number;
  height: number;
  /** How much of the canvas is above the screen. */
  above: number;
  /** Pixels for one step of the floors, when they are painted. */
  detail: number;
  ground: Rgb;
  night: number;
  /** The lamp, in pixels, and how far its light goes. */
  lamp: Point;
  reach: number;
  lens: Lens;
  lampHeight: number;
  rooms: PlacedRoom[];
  people: Person[];
  /** 0 when the ground has nobody on it, 1 when they all stand. */
  crowd: number;
  blocks: Block[];
  /** The camera above headings and pictures, in pixels. */
  blockLens: Lens;
  blockLampHeight: number;
  state: RoomState;
  time: number;
  font: string;
  /** What is different on a festival. */
  party: Party | null;
}

const DAY_LIGHT: readonly Rgb[] = [[1, 1, 1], [0.97, 0.972, 0.98], [0.82, 0.84, 0.9]];
const NIGHT_LIGHT: readonly Rgb[] = [[1, 0.98, 0.93], [0.58, 0.58, 0.74], [0.13, 0.15, 0.3]];
const FULL_LIGHT: Rgb = [1, 1, 1];
const ROOM_LIGHT: Rgb = [1, 0.95, 0.86];
const DAY_SHADOW: Rgb = [0.65, 0.68, 0.8];
const NIGHT_SHADOW: Rgb = [0.34, 0.35, 0.46];

const WALL_LIT = rgb("#eef1f6");
/** Sides of headings and pictures. Darker than walls, so the letters stay easy to read. */
const BLOCK_LIT = rgb("#bcc6da");
const BLOCK_SHADE = rgb("#74819f");
const BLOCK_LIT_NIGHT = rgb("#4c569c");
const WALL_SHADE = rgb("#8c9aba");
const WALL_LIT_NIGHT = rgb("#6a76bd");
const WALL_SHADE_NIGHT = rgb("#171d47");
const WALL_TOP = rgb("#ffffff");
const WALL_TOP_NIGHT = rgb("#8490d6");
const NIGHT = rgb("#141a40");
/** The dark along the foot of the walls. */
const DUSK: Rgb = [14, 20, 52];
const BALL_RED = rgb("#e0262b");

/** With fewer pixels than this for one step on the floor plan, small details can't be seen. */
const TINY = 16;

/** Light gets weaker with the distance from the lamp. */
function lightAt(scene: Scene, point: Point): Rgb {
  const [near, half, edge] = falloff(scene.night);
  const t = clamp(distance(point, scene.lamp) / scene.reach);
  return t < 0.36 ? mix(near, half, t / 0.36) : mix(half, edge, (t - 0.36) / 0.64);
}

let tones = { night: -1, light: DAY_LIGHT };

function falloff(night: number): readonly Rgb[] {
  if (tones.night !== night) tones = { night, light: DAY_LIGHT.map((day, i) => mix(day, NIGHT_LIGHT[i], night)) };
  return tones.light;
}

/* Shapes ready to draw, already moved to where they stand */

interface Edge {
  a: Point;
  b: Point;
  out: Point;
  /** Where the surface looks at both ends. On a curve it turns bit by bit. */
  outA: Point;
  outB: Point;
  middle: Point;
}

export interface Standing {
  solid: Solid;
  shape: Shape;
  dark: Shape;
  edges: Edge[];
  middle: Point;
  anchor: Point;
}

/** The outline on the floor plan of the room. */
interface Plan {
  key: string;
  shape: Shape;
  parts: number[];
  /** For each corner, a place on the floor away from the wall. */
  middle: Shape;
}

interface Built {
  key: string;
  plan: Plan;
  /** The outline where it stands. */
  outline: Shape;
  inside: Shape;
  /** How far the dark along the walls goes. */
  dim: Shape;
  outer: Edge[];
  inner: Edge[];
  furniture: Standing[];
  /** Places along the top of the walls, for festivals. */
  top?: { gap: number; points: Point[] };
}

/** Two sides that meet at a flatter angle than this belong to one curve. The numbers are cosines. */
const CURVE = { room: 0.6, letter: 0.94 } as const;

function edgesOf(shape: Shape, { longest = Infinity, inwards = false, curve = CURVE.room as number } = {}): Edge[] {
  const count = shape.length;
  const sign = inwards ? -1 : 1;
  const outs = shape.map((from, i): Point => {
    const [x, y] = normal(from, shape[(i + 1) % count]);
    return [x * sign, y * sign];
  });
  const lengths = shape.map((from, i) => distance(from, shape[(i + 1) % count]));
  /** Where the surface looks at the start of side `i`, seen from side `own`. */
  const turning = (i: number, own: number): Point => {
    const before = (i + count - 1) % count;
    const [a, b] = [outs[before], outs[i]];
    if (a[0] * b[0] + a[1] * b[1] < curve) return outs[own];
    // A long flat side stays flat, and the curve starts next to it.
    if (lengths[before] > lengths[i] * 3) return a;
    if (lengths[i] > lengths[before] * 3) return b;
    return direction([0, 0], [a[0] + b[0], a[1] + b[1]]);
  };
  return shape.flatMap((from, i) => {
    const next = (i + 1) % count;
    const to = shape[next];
    const out = outs[i];
    const [start, end] = [turning(i, i), turning(next, i)];
    const parts = Math.max(1, Math.ceil(distance(from, to) / longest));
    return Array.from({ length: parts }, (_, part) => {
      const a = along(from, to, part / parts);
      const b = along(from, to, (part + 1) / parts);
      return { a, b, out, outA: part ? out : start, outB: part + 1 < parts ? out : end, middle: along(a, b, 0.5) };
    });
  });
}

const along = (a: Point, b: Point, t: number): Point => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

/** Every room once for a look from close by, and once with fewer details. */
const built = new Map<string, Built>();

export function placer({ at, turn }: Pick<PlacedRoom, "at" | "turn">) {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return ([x, y]: Point): Point => [at[0] + x * c - y * s, at[1] + x * s + y * c];
}

export function stand(solid: Solid, place: (point: Point) => Point, few: boolean): Standing {
  const shape = (few ? solid.rough : solid.shape).map(place);
  return { solid, shape, dark: solid.dark.map(place), edges: edgesOf(shape), middle: centre(shape), anchor: place(solid.anchor) };
}

/** How far the soft corners of the walls go along both sides. */
const CORNER = 0.54;
const DENT = 0.3;
/** How far it is a little darker along the walls. */
const DIM = 0.62;

function planOf(room: Room, state: RoomState, few: boolean, key: string): Plan {
  const plain = room.outline(state, few);
  const { shape, from } = rounded(plain, CORNER, few ? 5 : 8, DENT);
  const middle = inset(plain, room.thickness + DIM);
  return { key, shape, parts: triangles(shape), middle: from.map((corner) => middle[corner]) };
}

function build(placed: PlacedRoom, state: RoomState, few: boolean): Built {
  const room = ROOMS[placed.id];
  const name = `${room.id} ${few}`;
  const land = room.id === "L" ? `${state.plot.top} ${state.plot.right}` : "";
  const key = `${placed.at} ${placed.turn.toFixed(4)} ${land}`;
  const known = built.get(name);
  if (known?.key === key) return known;

  const place = placer(placed);
  const plan = known?.plan.key === land ? known.plan : planOf(room, state, few, land);
  const outline = plan.shape.map(place);
  const inside = inset(outline, room.thickness);
  const parts: Built = {
    key,
    plan,
    outline,
    inside,
    dim: plan.middle.map(place),
    outer: edgesOf(outline, { longest: 1.7 }),
    inner: edgesOf(inside, { longest: 1.7, inwards: true }),
    furniture: ((few && room.sketch) || room.furniture).map((solid) => stand(solid, place, few)),
  };
  built.set(name, parts);
  return parts;
}

/** The walls of all rooms, for the people who walk around them. */
export const wallsOf = (rooms: PlacedRoom[], state: RoomState): Shape[] =>
  rooms.map((placed) => build(placed, state, true).outline);

/** Places along the top of the walls of a room, about this far from each other. */
export function alongWalls(placed: PlacedRoom, state: RoomState, few: boolean, gap: number): readonly Point[] {
  const shell = build(placed, state, few);
  if (shell.top?.gap === gap) return shell.top.points;
  const line = inset(shell.outline, ROOMS[placed.id].thickness / 2);
  const points: Point[] = [];
  let left = 0;
  line.forEach((a, i) => {
    const b = line[(i + 1) % line.length];
    const length = distance(a, b);
    for (; left < length; left += gap) points.push(along(a, b, left / length));
    left -= length;
  });
  shell.top = { gap, points };
  return points;
}

/* Everything upright */

/** Sides and tops get a little larger than they are, or the ground would shine through where two of them meet. */
const SNUG: Ink = { grow: 0.4 };

/** Only sides that face the point below the camera can be seen. */
const visible = (edge: Edge, lens: Lens) =>
  edge.out[0] * (lens.x - edge.a[0]) + edge.out[1] * (lens.y - edge.a[1]) > 0;

/** The four corners of a side, from one height to another. */
function trace(mesh: Mesh, lens: Lens, a: Point, b: Point, from: number, to: number) {
  mesh.see(lens, a, from);
  mesh.see(lens, b, from);
  mesh.see(lens, b, to);
  mesh.see(lens, a, to);
}

/** The direction from one point to another, one step long. */
function direction(from: Point, to: Point): Point {
  const d = distance(from, to) || 1;
  return [(to[0] - from[0]) / d, (to[1] - from[1]) / d];
}

/** 1 when a wall looks straight at the lamp, 0 when it looks away. */
function facing(at: Point, out: Point, lamp: Point): number {
  const x = lamp[0] - at[0];
  const y = lamp[1] - at[1];
  return Math.max(0, (out[0] * x + out[1] * y) / (Math.sqrt(x * x + y * y) || 1));
}

/** The sides of a wall. `colour` gets a place at its foot, and how much the wall looks at the lamp there. */
function addWall(mesh: Mesh, lens: Lens, edges: Edge[], height: number, lamp: Point, colour: (at: Point, bright: number) => Rgb) {
  const eye: Point = [lens.x, lens.y];
  for (const edge of edges) {
    if (!visible(edge, lens)) continue;
    mesh.next(distance(edge.middle, eye));
    const a = colour(edge.a, smooth(facing(edge.a, edge.outA, lamp) * 1.45));
    const b = colour(edge.b, smooth(facing(edge.b, edge.outB, lamp) * 1.45));
    trace(mesh, lens, edge.a, edge.b, 0, height);
    mesh.fill([a, b, b, a], SNUG);
  }
}

/** Where the shadow of a point at this height falls. */
function shadowAt(height: number, lamp: Point, lampHeight: number) {
  const k = height / (lampHeight - height);
  return (point: Point): Point => [point[0] + (point[0] - lamp[0]) * k, point[1] + (point[1] - lamp[1]) * k];
}

/** Shadows on the ground belong to rooms, people, or headings and pictures. Each has its own colour on the shadow sheet. */
const OF_ROOMS: Rgb = [255, 0, 0];
const OF_PEOPLE: Rgb = [0, 255, 0];
const OF_BLOCKS: Rgb = [0, 0, 255];

/** The shadow of thin walls along an outline: a strip from each piece to where its top falls. */
function addStrips(mesh: Mesh, lens: Lens, shape: Shape, lamp: Point, tip: (point: Point) => Point, of: Rgb) {
  const ink = blurred();
  const hair = (2 * Mesh.blur) / lens.scale();
  const line = shape.map((foot): [Point, Point] => [foot, tip(foot)]);
  let [a, end] = line[line.length - 1];
  for (const [b, next] of line) {
    const out = normal(a, b);
    // On the lit side of the wall it starts a little away from it, or its soft edge would show in front of the wall.
    const start = (foot: Point, top: Point): Point => {
      const [x, y] = direction(foot, lamp);
      const lit = x * out[0] + y * out[1];
      return lit > 0 ? along(foot, top, Math.min(1, hair / Math.max(0.2, lit) / (distance(foot, top) || 1))) : foot;
    };
    mesh.see(lens, start(a, end));
    mesh.see(lens, start(b, next));
    mesh.see(lens, next);
    mesh.see(lens, end);
    mesh.fill(of, ink);
    [a, end] = [b, next];
  }
}

/** The edges of a shadow fade out softly. */
const blurred = (): Ink => ({ grow: Mesh.blur, soft: Mesh.blur });

/**
 * Goes once around a thing without dents that is pulled away from a point. `add` gets every corner, and whether it
 * moves. Shadows are pulled away from the lamp, and tall things from the point below the camera.
 */
function pull(shape: Shape, from: Point, add: (corner: Point, moves: boolean) => void) {
  const away = (a: Point, b: Point) => (b[1] - a[1]) * (a[0] - from[0]) > (b[0] - a[0]) * (a[1] - from[1]);
  let before = away(shape[shape.length - 1], shape[0]);
  shape.forEach((corner, i) => {
    const now = away(corner, shape[i + 1] ?? shape[0]);
    if (before !== now) add(corner, before);
    add(corner, now);
    before = now;
  });
}

/* The scene */

/** The rooms are put together again only when `still` changes. People, headings and pictures are new every time. */
const standing = new Mesh();
const loose = new Mesh();
let rooms: Rooms | null = null;

interface Rooms {
  still: string;
  shadows: Part;
  /** Things of a festival that stand on the ground: the low ones, and those that hide people behind them. */
  low: Part;
  tall: Part;
  floors: { id: RoomId; part: Part; strength: number; film: Rgb; filmStrength: number }[];
  solids: Part;
  year: Part;
  glows: Part;
}

/** Says whether everything in the picture is up to date. */
export function drawScene(paint: Painter, scene: Scene): boolean {
  const { width, height, above, lamp, reach, night } = scene;
  const up = scene.rooms.filter((room) => room.up > 0.01);
  if (rooms?.still !== scene.still) rooms = addRooms(scene, up);

  loose.clear();
  const ground = loose.part(() => loose.sheet([0, -above, width, height - above], scene.ground, { own: 0 }));
  const people = scene.crowd > 0.01 ? addPeople(scene, up) : null;
  const blocks = scene.blocks.length ? addBlocks(scene) : null;
  const party = scene.party && scene.crowd > 0.01 ? scene.party.draw(loose, scene) : null;

  paint.begin({ width, height, above, lamp, reach, falloff: falloff(night), shadow: shadowTone(night) });
  const thrown = [people?.shadows, blocks?.shadows, party?.shadows].filter((part) => part !== undefined);
  paint.shadows([rooms.shadows, ...thrown]);
  paint.ground(ground);
  if (party) {
    paint.ground(party.flat);
    paint.shapes(rooms.low);
    paint.shapes(party.near);
    paint.glow(party.warm, 0.25, 0.48);
  }
  if (people) {
    paint.glow(people.torches, 0.25, 0.48);
    paint.shapes(people.bodies);
  }
  if (party) paint.shapes(rooms.tall);
  // People never stand in front of a wall, so the rooms cover them.
  for (const { id, part, ...ink } of rooms.floors) paint.floor(part, { picture: floorPicture(paint, scene, id), ...ink });
  paint.shapes(rooms.solids);
  if (rooms.year[1] < rooms.year[2]) paint.label(rooms.year, floorPicture(paint, scene, "U"));
  paint.glow(rooms.glows, 0.45, 0.38);
  if (party) {
    paint.shapes(party.air);
    paint.glow(party.sparks, 0.12, 0.35);
  }
  if (blocks) {
    paint.veil(blocks.veil);
    paint.shapes(blocks.bodies);
  }
  // The other floors are painted before anybody sees them, one each time.
  const next = ROOM_IDS.find((id) => !paint.knows(id));
  if (next) floorPicture(paint, scene, next);
  return !next && !paint.isBehind();
}

function floorPicture(paint: Painter, { state, font, detail }: Scene, id: RoomId): FloorPicture {
  const { story, plot } = state;
  const changes = { C: "", H: "", E: "", N: new Date().getMinutes(), U: story, L: `${plot.top} ${plot.right}` }[id];
  return paint.picture(id, `${detail} ${font} ${changes}`, FLOORS[id], detail, (g) => paintFloor(g, id, state, font));
}

/** A sinking room takes on the colour of the ground. */
const solidity = (room: PlacedRoom) => smooth(room.up * 1.6);

export const wallOf = ({ id, up, lift }: PlacedRoom) => ROOMS[id].wall * up * (1 + lift * 0.4);

const shadowTone = (night: number) => mix(DAY_SHADOW, NIGHT_SHADOW, night);

function addRooms(scene: Scene, rooms: PlacedRoom[]): Rooms {
  const { lens, state, time, night, lampHeight } = scene;
  const lamp = lens.toWorld(scene.lamp);
  const few = lens.scale() < TINY;
  const seen = (shape: Shape, z = 0) => shape.map((point) => lens.toScreen(point, z));
  const parts = rooms.map((placed) => {
    const place = placer(placed);
    const shell = build(placed, state, few);
    const moving = ROOMS[placed.id].moving?.(state, time).map((solid) => stand(solid, place, few)) ?? [];
    return { placed, place, shell, furniture: [...shell.furniture, ...moving], wall: wallOf(placed) };
  });
  const track = parts.find(({ placed }) => placed.id === "U");
  const ball: Point = track ? track.place(trackAt(state.story)) : [0, 0];
  const mesh = standing;
  mesh.clear();
  const props = scene.party?.props(rooms, few) ?? [];

  const shadows = mesh.part(() => {
    const ink = blurred();
    for (const { placed, shell, furniture, wall } of parts) {
      addStrips(mesh, lens, shell.outline, lamp, shadowAt(wall, lamp, lampHeight), OF_ROOMS);
      for (const { solid, dark } of furniture) {
        if (solid.base) continue;
        const tip = shadowAt(solid.height * placed.up, lamp, lampHeight);
        pull(dark, lamp, (corner, moves) => mesh.see(lens, moves ? tip(corner) : corner));
        mesh.fill(OF_ROOMS, ink);
      }
    }
    for (const { things, up } of props) {
      for (const { solid, dark } of things) {
        if (solid.base) continue;
        const tip = shadowAt(solid.height * up, lamp, lampHeight);
        pull(dark, lamp, (corner, moves) => mesh.see(lens, moves ? tip(corner) : corner));
        mesh.fill(OF_PEOPLE, ink);
      }
    }
  });
  const outside = (tall: boolean) =>
    mesh.part(() =>
      mesh.sort(() => {
        for (const { things, up, tall: own } of props) {
          if (own !== tall) continue;
          const place = { id: "C", at: [0, 0], turn: 0, up, lift: 0, lit: night * 0.35 } as const;
          for (const thing of things) addThing(mesh, scene, lamp, place, thing, [], 0);
        }
      }),
    );
  const [low, tall] = [outside(false), outside(true)];

  const floors = parts.map(({ placed, shell }) => {
    const strength = solidity(placed);
    const colour = mix(scene.ground, ROOMS[placed.id].floor, strength);
    const own = placed.lit * 0.9;
    return {
      id: placed.id,
      part: mesh.part(() => mesh.shape(seen(shell.outline), colour, { own, parts: shell.plan.parts, on: shell.plan.shape })),
      strength,
      film: filmLight(state.film, time),
      filmStrength: placed.id === "C" ? 0.42 * Math.max(placed.lit, clamp(night * 2)) * strength : 0,
    };
  });

  const solids = mesh.part(() => {
    // A little less light where the floor meets the walls.
    for (const { shell } of parts) {
      mesh.blend(seen(shell.inside), seen(shell.dim), DUSK, DUSK, [0.22 + night * 0.18, 0]);
    }
    mesh.sort(() => {
      for (const { placed, shell, furniture, wall } of parts) {
        addWalls(mesh, scene, lamp, placed, shell, wall);
        for (const thing of furniture) addThing(mesh, scene, lamp, placed, thing, shell.outline, wall);
      }
    });
    const top = mix(WALL_TOP, WALL_TOP_NIGHT, night * 0.8);
    for (const { placed, shell, wall } of parts) {
      mesh.band(seen(shell.outline, wall), seen(shell.inside, wall), mix(scene.ground, top, solidity(placed)), { own: 0 });
    }
    if (track) addBall(mesh, scene, track.placed, ball);
  });
  const year = mesh.part(() => track && addYear(mesh, lens, track.placed, ball));

  const dusk = smooth((night - 0.35) * 1.6);
  const glows = mesh.part(() => {
    for (const { placed, place, shell, wall } of parts) {
      const walls = seen(shell.outline, wall);
      for (const { at, z, radius, colour, strength, off, day } of ROOMS[placed.id].glows?.(state, time) ?? []) {
        const on = Math.max(placed.lit, off ? 0 : lerp(day ?? 0, 1, dusk));
        if (on < 0.02) continue;
        mesh.glow(walls, lens.toScreen(place(at), z), radius * lens.scale(z), colour, strength * on * solidity(placed), shell.plan.parts);
      }
    }
  });
  return { still: scene.still, shadows, low, tall, floors, solids, year, glows };
}

function addWalls(mesh: Mesh, scene: Scene, lamp: Point, placed: PlacedRoom, { outer, inner }: Built, height: number) {
  const { lens, night, ground } = scene;
  const strength = solidity(placed);
  const add = (edges: Edge[], bounce: Rgb, own: number) => {
    const dark = night * 0.85 * (1 - own);
    const lit = mix(WALL_LIT, WALL_LIT_NIGHT, dark);
    const shade = mix(mix(WALL_SHADE, WALL_SHADE_NIGHT, dark), bounce, 0.24);
    addWall(mesh, lens, edges, height, lamp, (at, bright) =>
      under(mix(ground, mix(shade, lit, bright), strength), mix(lightAt(scene, lens.toScreen(at)), ROOM_LIGHT, own)),
    );
  };
  add(outer, ground, 0);
  add(inner, ROOMS[placed.id].floor, placed.lit * 0.85);
}

/** A piece of furniture: the sides that show, then its top. */
function addThing(mesh: Mesh, scene: Scene, lamp: Point, placed: PlacedRoom, thing: Standing, walls: Shape, wall: number) {
  const { lens, night, ground, lampHeight } = scene;
  const { solid, shape, edges, middle, anchor } = thing;
  const eye: Point = [lens.x, lens.y];
  const own = placed.lit;
  const strength = solidity(placed);
  const height = solid.height * placed.up;
  const base = solid.base * placed.up;
  const screen = lens.toScreen(middle, height);

  let light = mix(lightAt(scene, screen), ROOM_LIGHT, own * 0.9);
  if (!solid.glows && inShadow(middle, height, walls, wall, lamp, lampHeight)) {
    light = under(light, mix(FULL_LIGHT, shadowTone(night), 0.85 * (1 - own * 0.6)));
  }
  const paint = (colour: Rgb): Rgb =>
    solid.glows
      ? mix(ground, colour, strength)
      : under(mix(ground, mix(colour, NIGHT, night * 0.3 * (1 - own)), strength), light);
  const top = paint(solid.top);
  const dull = paint(solid.side);
  const side = (at: Point, out: Point) => mix(dull, top, 0.55 * facing(at, out, lamp));

  mesh.next(distance(anchor, eye) - solid.order * 0.01);
  const corner = lens.toScreen(shape[0], height);
  if (distance(corner, lens.toScreen(shape[0], base)) < 1.2) {
    // Almost no side shows, so one colour is enough for it.
    pull(shape, eye, (corner, moves) => mesh.see(lens, corner, moves ? height : base));
    mesh.fill(side(middle, direction(middle, eye)), SNUG);
  } else {
    addSides(mesh, lens, edges, base, height, side);
  }
  for (const corner of shape) mesh.see(lens, corner, height);
  mesh.fill(top, SNUG);
}

/** The triangles between a row of corners and the same row on its way back. */
const ladders: number[][] = [];
function ladder(n: number): number[] {
  return (ladders[n] ??= Array.from({ length: n - 1 }, (_, i) => [i, i + 1, 2 * n - 2 - i, i, 2 * n - 2 - i, 2 * n - 1 - i]).flat());
}

/** The sides that show, as one surface that goes around the corners without a seam. */
function addSides(mesh: Mesh, lens: Lens, edges: Edge[], base: number, height: number, colour: (at: Point, out: Point) => Rgb) {
  const shows = edges.map((edge) => visible(edge, lens));
  // The first side that shows comes after one that doesn't.
  const start = shows.findIndex((is, i) => is && !shows[(i + shows.length - 1) % shows.length]);
  if (start < 0) return;
  const line: Point[] = [];
  const colours: Rgb[] = [];
  let before: Edge | null = null;
  for (let i = start; shows[i % edges.length] && i < start + edges.length; i++) {
    const edge = edges[i % edges.length];
    if (before?.outB[0] !== edge.outA[0] || before.outB[1] !== edge.outA[1]) {
      line.push(edge.a);
      colours.push(colour(edge.a, edge.outA));
    }
    line.push(edge.b);
    colours.push(colour(edge.b, edge.outB));
    before = edge;
  }
  const n = line.length;
  for (let i = 0; i < n; i++) mesh.see(lens, line[i], base);
  for (let i = n - 1; i >= 0; i--) {
    mesh.see(lens, line[i], height);
    colours.push(colours[i]);
  }
  mesh.fill(colours, { grow: SNUG.grow, parts: ladder(n) });
}

/* People */

export interface Walker {
  person: Person;
  at: Point;
  /** One step ahead of them, and one to their right. */
  ahead: Point;
  right: Point;
  /** 0 is flat on the ground, 1 is standing. */
  up: number;
  height: number;
}

export const HEAD = 1.62;
export const SHOULDERS = 1.36;
const HIPS = 0.8;
/** From this high up, real heights make people near the edge look as if they lie down. */
export const LEAN = 0.5;
/** The warm light people carry in the dark. */
export const TORCH = rgb("#ffc474");

function peopleIn({ people, crowd, lens, width, height, above, party }: Scene): Walker[] {
  const edge = lens.scale() * 4;
  return people.flatMap((person) => {
    const { at, angle, size } = person;
    const up = smooth(crowd * person.shown);
    const [x, y] = lens.toScreen(at);
    if (up < 0.02 || x < -edge || y < -above - edge || x > width + edge || y > height - above + edge) return [];
    const way = party?.theme.backwards ? -size : size;
    const [c, s] = [Math.cos(angle) * way, Math.sin(angle) * way];
    return [{ person, at, ahead: [c, s], right: [-s, c], up, height: HEAD * size * up }];
  });
}

/** A place next to somebody: so far ahead of them, and so far to their right. */
export const beside = ({ at, ahead, right }: Walker, a: number, r: number): Point => [
  at[0] + ahead[0] * a + right[0] * r,
  at[1] + ahead[1] * a + right[1] * r,
];

/** The outline of a shadow from the feet to the head: height, half of its width there, and a little extra length. */
const SHADOW = [
  [0, 0.07, -0.1], [0, 0.12, -0.04], [HIPS, 0.18, 0], [1.15, 0.24, 0], [SHOULDERS, 0.25, 0], [SHOULDERS, 0.2, 0.08],
  [HEAD, 0.13, -0.03], [HEAD, 0.15, 0.04], [HEAD, 0.12, 0.12], [HEAD, 0.05, 0.17],
] as const;

function addShadowOf(mesh: Mesh, { person: { at, size }, up }: Walker, lens: Lens, lamp: Point, lampHeight: number) {
  const [x, y] = direction(lamp, at);
  const far = distance(at, lamp) || 1;
  const add = ([z, half, extra]: (typeof SHADOW)[number], side: number) => {
    const k = (z * size * up) / (lampHeight - z * size * up);
    const along = far * k + extra;
    const across = half * side * size * (1 + k);
    mesh.see(lens, [at[0] + x * along - y * across, at[1] + y * along + x * across]);
  };
  for (const part of SHADOW) add(part, -1);
  for (let i = SHADOW.length - 1; i >= 0; i--) add(SHADOW[i], 1);
  mesh.fill(OF_PEOPLE, blurred());
}

function addPeople(scene: Scene, rooms: PlacedRoom[]) {
  const { lens, night, lampHeight, state } = scene;
  const lamp = lens.toWorld(scene.lamp);
  const people = peopleIn(scene);
  const walls = wallsOf(rooms, state);
  const dusk = smooth((night - 0.35) * 1.6);

  const shadows = loose.part(() => {
    for (const walker of people) addShadowOf(loose, walker, lens, lamp, lampHeight);
  });
  const torches = loose.part(() => {
    if (dusk < 0.02) return;
    const radius = 1.5 * lens.scale();
    for (const walker of people) {
      if (!walker.person.torch) continue;
      const at = lens.toScreen(beside(walker, 0.75, 0.1));
      loose.glow(box(...at, radius * 2, radius * 2), at, radius, scene.party?.theme.torch ?? TORCH, 0.75 * dusk * walker.up);
    }
  });
  const bodies = loose.part(() => {
    loose.sort(() => {
      for (const walker of people) {
        const covered = walls.some((wall, i) => inShadow(walker.at, walker.height, wall, wallOf(rooms[i]), lamp, lampHeight));
        addPerson(loose, scene, walker, lamp, covered);
      }
    });
  });
  return { shadows, torches, bodies };
}

/** Corners between the two ends of a line, so far across and so far out. */
const ROUND_END = [135, 90, 45].map((angle) => [Math.cos((angle * TURN) / 360), Math.sin((angle * TURN) / 360)] as const);

/** From the shoes to the hair. */
function addPerson(mesh: Mesh, scene: Scene, walker: Walker, lamp: Point, covered: boolean) {
  const { lens, night, ground } = scene;
  const { person, at, up } = walker;
  const far = distance(at, [lens.x, lens.y]);
  const tall = LEAN * person.size * up;
  const shade = covered ? mix(FULL_LIGHT, shadowTone(night), 0.85) : FULL_LIGHT;
  const light = under(mix(lightAt(scene, lens.toScreen(at)), ROOM_LIGHT, night * 0.18), shade);
  const paint = (colour: Rgb): Rgb => under(mix(ground, mix(colour, NIGHT, night * 0.22), up), light);

  // The camera is above the middle, so what shows of a body is the side that faces the middle.
  // Nobody can count the arms and corners of somebody who is a few pixels wide.
  const tiny = lens.scale() < TINY;
  const [x, y]: Point = far > 0.01 ? [(at[0] - lens.x) / far, (at[1] - lens.y) / far] : [0, 1];
  const side = 0.62 + 0.38 * facing(at, [-x, -y], lamp);
  const dim: Rgb = [side, side, lerp(side, 1, 0.25)];
  const upTo = (from: Point, low: number, to: Point, high: number, thin: number, wide: number, colour: Rgb) => {
    const add = (point: Point, z: number, w: number, out = 0) =>
      mesh.see(lens, [point[0] - y * w - x * out, point[1] + x * w - y * out], z * tall);
    add(from, low, -thin);
    // Hands, shoes and the hem of a coat are round.
    if (!tiny) for (const [w, out] of ROUND_END) add(from, low, w * thin, out * Math.min(thin, 0.1));
    add(from, low, thin);
    add(to, high, wide);
    add(to, high, -wide);
    mesh.fill(colour, SNUG);
  };
  const sides = tiny ? 10 : lens.scale() < 50 ? 12 : 18;
  const flat = (ahead: number, along: number, across: number, z: number, colour: Rgb) => {
    for (let i = 0; i < sides; i++) {
      const angle = (TURN * i) / sides;
      mesh.see(lens, beside(walker, ahead + Math.cos(angle) * along, Math.sin(angle) * across), z * tall);
    }
    mesh.fill(colour, SNUG);
  };

  mesh.next(far);
  const step = Math.sin(person.stride) * 0.24 * clamp(person.pace / 0.8);
  const [trousers, coat] = [paint(person.trousers), paint(person.coat)];
  for (const leg of [-1, 1]) {
    upTo(beside(walker, step * leg, 0.1 * leg), 0, beside(walker, 0, 0.08 * leg), HIPS + 0.08, 0.075, 0.1, under(trousers, dim));
  }
  upTo(at, HIPS - 0.08, at, SHOULDERS, 0.17, 0.2, under(coat, dim));
  for (const arm of tiny ? [] : [-1, 1]) {
    const hand = beside(walker, -step * arm * 0.8 + 0.04, 0.27 * arm);
    upTo(hand, HIPS, beside(walker, 0, 0.24 * arm), SHOULDERS, 0.045, 0.06, under(coat, [side * 0.88, side * 0.88, side * 0.92]));
  }
  flat(0, 0.15, 0.29, SHOULDERS, coat);
  flat(0.03, 0.15, 0.13, HEAD, paint(person.hair));
  scene.party?.dress(mesh, lens, walker, paint);
}

/** True when a wall stands between the lamp and the top of a thing. */
function inShadow(at: Point, height: number, walls: Shape, wall: number, lamp: Point, lampHeight: number) {
  // On its way to the lamp, the light is higher than the wall after this part of the way.
  const near = (wall - height) / (lampHeight - height);
  if (near <= 0) return false;
  const end = along(at, lamp, near);
  let a = walls[walls.length - 1];
  for (const b of walls) {
    if (crossing(at, end, a, b)) return true;
    a = b;
  }
  return false;
}

/* The ball on the story track */

function sizeOfBall(lens: Lens, placed: PlacedRoom, at: Point) {
  const height = BALL.height * placed.up;
  const [x, y] = lens.toScreen(at, height);
  return { x, y, radius: BALL.radius * lens.scale(height) * solidity(placed) };
}

/** Brightest where the lamp hits it, darker towards its edge. */
function addBall(mesh: Mesh, scene: Scene, placed: PlacedRoom, at: Point) {
  const { lens, lamp } = scene;
  const { x, y, radius } = sizeOfBall(lens, placed, at);
  if (radius < 1) return;
  const light = mix(lightAt(scene, [x, y]), ROOM_LIGHT, Math.max(placed.lit, scene.night * 0.5));
  const colour = under(mix(scene.ground, BALL_RED, solidity(placed)), light);
  const [bright, dark] = [mix(colour, [255, 255, 255], 0.34), under(colour, [0.66, 0.62, 0.74])];
  const reach = distance([x, y], lamp) + radius * 3;
  const ring = (t: number) => {
    const off = 1 - t;
    return disc(
      x + ((lamp[0] - x) / reach) * radius * 0.55 * off,
      y + ((lamp[1] - y) / reach) * radius * 0.55 * off,
      radius * lerp(0.05, 1, t),
      64,
    );
  };
  mesh.shape(ring(1), dark);
  mesh.blend(ring(1), ring(0.5), dark, colour);
  mesh.blend(ring(0.5), ring(0), colour, bright);
  mesh.shape(ring(0), bright);
}

function addYear(mesh: Mesh, lens: Lens, placed: PlacedRoom, at: Point) {
  const { x, y, radius } = sizeOfBall(lens, placed, at);
  if (radius < 1) return;
  const [left, top, right, bottom] = YEAR.box;
  const scale = (radius * 0.72) / YEAR.size;
  const [w, h] = [((right - left) / 2) * scale, ((bottom - top) / 2) * scale];
  const middle = y + radius * 0.04;
  mesh.sheet([x - w, middle - h, x + w, middle + h], [255, 255, 255], { alpha: solidity(placed) }, YEAR.box);
}

/* Headings and pictures */

function addBlocks(scene: Scene) {
  const { blocks, blockLens: lens, blockLampHeight, lamp, night, ground } = scene;
  const all = blocks.map((block) => ({
    ...block,
    feet: block.shapes.map((shape) => shape.map((point) => lens.toWorld(point, block.height))),
  }));

  const first = loose.corners;
  const shadows = loose.part(() => {
    for (const { feet, height, parts } of all) {
      const tip = shadowAt(height, lamp, blockLampHeight);
      feet.forEach((shape, i) => {
        addStrips(loose, lens, shape, lamp, tip, OF_BLOCKS);
        for (const corner of shape) loose.see(lens, corner);
        loose.fill(OF_BLOCKS, { parts: parts?.[i] });
        for (const corner of shape) loose.see(lens, tip(corner));
        loose.fill(OF_BLOCKS, { ...blurred(), parts: parts?.[i] });
      });
    }
  });
  const veil = loose.part(() => loose.sheet(loose.around(first), [0, 0, 0]));

  const bodies = loose.part(() => {
    loose.sort(() => {
      for (const { feet, height, strength } of all) {
        const lit = mix(ground, mix(BLOCK_LIT, BLOCK_LIT_NIGHT, night * 0.85), 0.9 * strength);
        const shade = mix(ground, mix(BLOCK_SHADE, WALL_SHADE_NIGHT, night * 0.85), 0.76 * strength);
        for (const shape of feet) {
          addWall(loose, lens, edgesOf(shape, { longest: 90, curve: CURVE.letter }), height, lamp, (at, bright) =>
            under(mix(shade, lit, bright), mix(lightAt(scene, lens.toScreen(at)), ROOM_LIGHT, night * 0.4)),
          );
        }
      }
    });
    const top = mix(WALL_TOP, WALL_TOP_NIGHT, night * 0.3);
    for (const { shapes, parts, strength } of all) {
      shapes.forEach((shape, i) => loose.shape(shape, mix(ground, top, strength), { own: night * 0.55, parts: parts?.[i] }));
    }
  });
  return { shadows, veil, bodies };
}
