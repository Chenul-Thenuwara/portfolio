import { mix, rgb, under, type Rgb } from "./colour";
import type { Person } from "./crowd";
import { FLOORS, paintFloor, YEAR } from "./floors";
import {
  box,
  clamp,
  crossing,
  disc,
  distance,
  inset,
  lerp,
  limitsOf,
  normal,
  rounded,
  smooth,
  triangles,
  TURN,
  type Point,
  type Shape,
} from "./geometry";
import { BALL, filmLight, ROOM_IDS, ROOMS, trackAt, type Room, type RoomId, type Solid } from "./letters";
import { along, CURVE, edgesOf, Model, Queue, Stock, type Edge, type Thing } from "./solids";
import { Mesh, SNUG, type FloorPicture, type Ink, type Painter, type Part, type Shadows, type Solids } from "./paint";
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
  /** Places along the top of the walls, for festivals. */
  top?: { gap: number; points: Point[] };
}

/** Every room once for a look from close by, and once with fewer details. */
const built = new Map<string, Built>();

export function placer({ at, turn }: Pick<PlacedRoom, "at" | "turn">) {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return ([x, y]: Point): Point => [at[0] + x * c - y * s, at[1] + x * s + y * c];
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

interface Outline {
  key: string;
  plan: Plan;
  outline: Shape;
}

/** The only room that changes its shape is the L. */
const landOf = (id: RoomId, { plot }: RoomState) => (id === "L" ? `${plot.top} ${plot.right}` : "");

const outlines = new Map<string, Outline>();

function outlineOf(placed: Pick<PlacedRoom, "id" | "at" | "turn">, state: RoomState, few: boolean, use = "place"): Outline {
  const room = ROOMS[placed.id];
  const name = `${room.id} ${few} ${use}`;
  const land = landOf(room.id, state);
  const key = `${placed.at} ${placed.turn.toFixed(4)} ${land}`;
  const known = outlines.get(name);
  if (known?.key === key) return known;
  const plan = known?.plan.key === land ? known.plan : planOf(room, state, few, land);
  const fresh = { key, plan, outline: plan.shape.map(placer(placed)) };
  outlines.set(name, fresh);
  return fresh;
}

function build(placed: PlacedRoom, state: RoomState, few: boolean): Built {
  const room = ROOMS[placed.id];
  const name = `${room.id} ${few}`;
  const { key, plan, outline } = outlineOf(placed, state, few);
  const known = built.get(name);
  if (known?.key === key) return known;

  const place = placer(placed);
  const inside = inset(outline, room.thickness);
  const parts: Built = {
    key,
    plan,
    outline,
    inside,
    dim: plan.middle.map(place),
  };
  built.set(name, parts);
  return parts;
}

/** The walls of all rooms, for the people who walk around them. */
export const wallsOf = (rooms: PlacedRoom[], state: RoomState): Shape[] => rooms.map((placed) => outlineOf(placed, state, true).outline);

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

const TIGHT: Ink = { grow: SNUG };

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
    mesh.fill([a, b, b, a], TIGHT);
  }
}

/** Where the shadow of a point at this height falls. */
function shadowAt(height: number, lamp: Point, lampHeight: number) {
  const k = height / (lampHeight - height);
  return (point: Point): Point => [point[0] + (point[0] - lamp[0]) * k, point[1] + (point[1] - lamp[1]) * k];
}

/** Shadows on the ground belong to rooms (red), people, or headings and pictures. Each has its own colour on the shadow sheet. */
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


/* The scene */

/** The rooms are put together again only when `still` changes. People, headings and pictures are new every time. */
const standing = new Mesh();
const loose = new Mesh();
const stock = new Stock();
const queue = new Queue(stock);
let rooms: Rooms | null = null;

type Range = readonly [from: number, to: number];

interface Rooms {
  still: string;
  solids: Solids;
  /** Things of a festival that stand on the ground: the low ones, and those that hide people behind them. */
  low: Range;
  tall: Range;
  floors: { id: RoomId; part: Part; strength: number; film: Rgb; filmStrength: number }[];
  /** The dark along the foot of the walls. */
  dusk: Part;
  upright: Range;
  tops: Part;
  year: Part;
  glows: Part;
}

/** Says whether everything in the picture is up to date. */
export function drawScene(paint: Painter, scene: Scene): boolean {
  const { width, height, above, lamp, reach, night } = scene;
  Mesh.view = [-2, -above - 2, width + 2, height - above + 2];
  const up = scene.rooms.filter((room) => room.up > 0.01);
  if (rooms?.still !== scene.still) rooms = addRooms(scene, up);

  loose.clear();
  const ground = loose.part(() => loose.sheet([0, -above, width, height - above], scene.ground, { own: 0 }));
  const people = scene.crowd > 0.01 ? addPeople(scene, up) : null;
  const blocks = scene.blocks.length ? addBlocks(scene) : null;
  const party = scene.party && scene.crowd > 0.01 ? scene.party.draw(loose, scene) : null;

  paint.begin({ width, height, above, lamp, reach, falloff: falloff(night), shadow: shadowTone(night) });
  const thrown = [people?.shadows, blocks?.shadows, party?.shadows].filter((part) => part !== undefined);
  paint.shadows(thrown, rooms.solids);
  paint.ground(ground);
  if (party) {
    paint.ground(party.flat);
    paint.solids(rooms.solids, rooms.low);
    paint.shapes(party.near);
    paint.glow(party.warm, 0.25, 0.48);
  }
  if (people) {
    paint.glow(people.torches, 0.25, 0.48);
    paint.shapes(people.bodies);
  }
  if (party) paint.solids(rooms.solids, rooms.tall);
  // People never stand in front of a wall, so the rooms cover them.
  for (const { id, part, ...ink } of rooms.floors) paint.floor(part, { picture: floorPicture(paint, scene, id), ...ink });
  paint.shapes(rooms.dusk);
  paint.solids(rooms.solids, rooms.upright);
  paint.shapes(rooms.tops);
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

/** The corners of the rectangle around a shape. */
function cornersOf(shape: Shape): Shape {
  const { left, right, top, bottom } = limitsOf(shape);
  return [[left, top], [right, top], [right, bottom], [left, bottom]];
}

/** Whether the rectangle around these places on the screen shows. A little more than that counts too. */
function isInView(places: Shape): boolean {
  const [l, t, r, b] = Mesh.view;
  return (
    places.some(([x]) => x > l - 30) && places.some(([x]) => x < r + 30) &&
    places.some(([, y]) => y > t - 30) && places.some(([, y]) => y < b + 30)
  );
}

/** Everything that stands in a room, on its own plan. */
function modelOf(id: RoomId, state: RoomState, few: boolean): Model {
  const room = ROOMS[id];
  const land = landOf(id, state);
  return stock.get(`${id} ${few}`, land, () => {
    const { shape } = outlineOf({ id, at: [0, 0], turn: 0 }, state, few, "plan").plan;
    const inside = inset(shape, room.thickness);
    const furniture = [...((few && room.sketch) || room.furniture), ...movingIn(id, state, 0)];
    const walls = { outer: edgesOf(shape, { longest: 1.7 }), inner: edgesOf(inside, { longest: 1.7, inwards: true }) };
    return new Model([{ solids: furniture, place: (point) => point }], few, walls);
  });
}

const moved = new Map<RoomId, { state: RoomState; solids: Solid[] }>();

function movingIn(id: RoomId, state: RoomState, time: number): Solid[] {
  const { moving, flickers } = ROOMS[id];
  if (!moving) return [];
  const known = moved.get(id);
  if (known?.state === state && !flickers) return known.solids;
  const solids = moving(state, time);
  moved.set(id, { state, solids });
  return solids;
}

/** Where the letters go in the list of places. After them comes the ground, for the things of a festival. */
const GROUND = ROOM_IDS.length;
const places = new Float32Array((GROUND + 1) * 4);
places.set([0, 0, 1, 0], GROUND * 4);

function addRooms(scene: Scene, rooms: PlacedRoom[]): Rooms {
  const { lens, state, time, night, lampHeight, party } = scene;
  const lamp = lens.toWorld(scene.lamp);
  const few = lens.scale() < TINY;
  const seen = (shape: Shape, z = 0) => shape.map((point) => lens.toScreen(point, z));
  // All rooms are made at once, also those that nobody sees yet. Later there is no time for it.
  for (const id of ROOM_IDS) for (const rough of [false, true]) modelOf(id, state, rough);
  const parts = rooms.map((placed) => {
    const model = modelOf(placed.id, state, few);
    return { placed, place: placer(placed), shell: build(placed, state, few), model, wall: wallOf(placed) };
  });
  // Somebody close to one letter doesn't see the others. Most of the way that is less than half of the work.
  const showing = parts.filter(({ shell, wall }) => {
    const box = cornersOf(shell.outline);
    return isInView([...seen(box), ...seen(box, wall)]);
  });
  const track = showing.find(({ placed }) => placed.id === "U");
  const ball: Point = track ? track.place(trackAt(state.story)) : [0, 0];
  const mesh = standing;
  mesh.clear();

  queue.clear();
  const shadows: Shadows[] = [];
  /** Colours and heights of the things in a model. Those that show get in the queue. */
  const addThings = (model: Model, placed: PlacedRoom, spot: number, shape: Shape, wall: number, shows: (thing: Thing) => boolean, late: readonly Solid[] = []) => {
    const back = placer({ at: [0, 0], turn: -placed.turn });
    const toPlan = (point: Point) => back([point[0] - placed.at[0], point[1] - placed.at[1]]);
    const [eye, light] = [toPlan([lens.x, lens.y]), toPlan(lamp)];
    const place = placer(placed);
    model.things.forEach((thing, i) => {
      const solid = late[i - model.things.length + late.length] ?? thing.solid;
      const [low, high] = [solid.base * placed.up, solid.height * placed.up];
      const screen = lens.toScreen(place(thing.middle), high);
      const isThere = shows(thing) && isNear(screen, thing.reach * lens.scale(high) + distance(screen, lens.toScreen(place(thing.middle), low)));
      const [top, side] = isThere ? coloursOf(scene, placed, solid, screen, thing.middle, high, shape, wall, light) : [DUSK, DUSK];
      stock.record(model.firstRecord + i, top, side, low, high, spot, -1);
      if (isThere) queue.thing(model, i, eye);
    });
    return eye;
  };

  // The things of a festival don't belong to a room, so they are on the plan of the whole ground.
  const props = party?.props() ?? [];
  const up = rooms.length ? smooth(Math.max(...rooms.map((room) => room.up))) : 0;
  const outside = (tall: boolean): Range => {
    const own = props.filter((prop) => Boolean(prop.tall) === tall);
    if (!own.length || up < 0.02) return [0, 0];
    const model = stock.get(`props ${tall} ${few}`, party!.version, () => {
      return new Model(own.map(({ solids, at, turn = 0 }) => ({ solids, place: placer({ at, turn }) })), few);
    });
    addThings(model, { id: "C", at: [0, 0], turn: 0, up, lift: 0, lit: night * 0.35 }, GROUND, [], 0, () => true);
    shadows.push({ model, range: model.shadows, isPeople: true });
    return queue.finish();
  };
  const [low, tall] = [outside(false), outside(true)];

  for (const { placed, shell, model, wall } of parts) {
    const spot = ROOM_IDS.indexOf(placed.id);
    places.set([...placed.at, Math.cos(placed.turn), Math.sin(placed.turn)], spot * 4);
    const isShowing = showing.some((part) => part.placed === placed);
    const fall = shadowAt(wall, lamp, lampHeight);
    const box = cornersOf(shell.outline);
    const throws = isInView([...seen(box), ...seen(box.map(fall))]);
    if (!isShowing && !throws) continue;
    const eye = addThings(model, placed, spot, shell.plan.shape, wall, () => isShowing, movingIn(placed.id, state, time));
    const strength = solidity(placed);
    const sides = [[model.outer, scene.ground, 0], [model.inner, ROOMS[placed.id].floor, placed.lit * 0.85]] as const;
    sides.forEach(([range, bounce, own], i) => {
      const dark = night * 0.85 * (1 - own);
      const lit = mix(WALL_LIT, WALL_LIT_NIGHT, dark);
      const shade = mix(mix(WALL_SHADE, WALL_SHADE_NIGHT, dark), bounce, 0.24);
      stock.record(model.firstRecord + model.things.length + i, mix(scene.ground, lit, strength), mix(scene.ground, shade, strength), 0, wall, spot, own);
      if (isShowing) queue.walls(model, range, eye);
    });
    if (throws) shadows.push({ model, range: model.wallShadows, isPeople: false }, { model, range: model.shadows, isPeople: false });
  }
  const upright = queue.finish();
  const solids: Solids = { stock, queue, places, shadows, camera: lens, lamp, lampHeight };

  const floors = showing.map(({ placed, shell }) => {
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

  const dusk = mesh.part(() => {
    // A little less light where the floor meets the walls.
    for (const { shell } of showing) {
      mesh.blend(seen(shell.inside), seen(shell.dim), DUSK, DUSK, [0.22 + night * 0.18, 0]);
    }
  });
  const tops = mesh.part(() => {
    const top = mix(WALL_TOP, WALL_TOP_NIGHT, night * 0.8);
    for (const { placed, shell, wall } of showing) {
      mesh.band(seen(shell.outline, wall), seen(shell.inside, wall), mix(scene.ground, top, solidity(placed)), { own: 0 });
    }
    if (track) addBall(mesh, scene, track.placed, ball);
  });
  const year = mesh.part(() => track && addYear(mesh, lens, track.placed, ball));

  const evening = smooth((night - 0.35) * 1.6);
  const glows = mesh.part(() => {
    for (const { placed, place, shell, wall } of showing) {
      const walls = seen(shell.outline, wall);
      for (const { at, z, radius, colour, strength, off, day } of ROOMS[placed.id].glows?.(state, time) ?? []) {
        const on = Math.max(placed.lit, off ? 0 : lerp(day ?? 0, 1, evening));
        if (on < 0.02) continue;
        mesh.glow(walls, lens.toScreen(place(at), z), radius * lens.scale(z), colour, strength * on * solidity(placed), shell.plan.parts);
      }
    }
  });
  return { still: scene.still, solids, low, tall, floors, dusk, upright, tops, year, glows };
}

/** Whether something round shows, with its middle there and this large. */
function isNear([x, y]: Point, reach: number) {
  const [l, t, r, b] = Mesh.view;
  return x + reach > l && x - reach < r && y + reach > t && y - reach < b;
}

/** The colours of the top and of the sides of a piece of furniture. Places are on the plan of its room. */
function coloursOf(scene: Scene, placed: PlacedRoom, solid: Solid, screen: Point, middle: Point, height: number, walls: Shape, wall: number, lamp: Point): [Rgb, Rgb] {
  const { night, ground, lampHeight } = scene;
  const own = placed.lit;
  const strength = solidity(placed);
  if (solid.glows) return [mix(ground, solid.top, strength), mix(ground, solid.side, strength)];
  let light = mix(lightAt(scene, screen), ROOM_LIGHT, own * 0.9);
  if (inShadow(middle, height, walls, wall, lamp, lampHeight)) {
    light = under(light, mix(FULL_LIGHT, shadowTone(night), 0.85 * (1 - own * 0.6)));
  }
  const paint = (colour: Rgb): Rgb => under(mix(ground, mix(colour, NIGHT, night * 0.3 * (1 - own)), strength), light);
  return [paint(solid.top), paint(solid.side)];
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

const SIDES = [-1, 1] as const;

/** Points on a circle, always the same few. */
const rings = new Map<number, Shape>();
function ringOf(count: number): Shape {
  let ring = rings.get(count);
  if (!ring) rings.set(count, (ring = Array.from({ length: count }, (_, i): Point => [Math.cos((TURN * i) / count), Math.sin((TURN * i) / count)])));
  return ring;
}

/** From the shoes to the hair. */
function addPerson(mesh: Mesh, scene: Scene, walker: Walker, lamp: Point, covered: boolean) {
  const { lens, night, ground } = scene;
  const { person, at, up, ahead, right } = walker;
  const { cx, cy } = lens;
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
  /** A leg, an arm or a coat: from one place at one height to another, thin at the start and wide at the end. */
  const upTo = (a: number, r: number, low: number, toA: number, toR: number, high: number, thin: number, wide: number, colour: Rgb) => {
    const foot = lens.scale(low * tall);
    const fx = cx + (at[0] + ahead[0] * a + right[0] * r - lens.x) * foot;
    const fy = cy + (at[1] + ahead[1] * a + right[1] * r - lens.y) * foot;
    mesh.to(fx + y * thin * foot, fy - x * thin * foot);
    // Hands, shoes and the hem of a coat are round.
    if (!tiny) {
      const deep = Math.min(thin, 0.1) * foot;
      for (const [across, out] of ROUND_END) {
        const w = across * thin * foot;
        mesh.to(fx - y * w - x * out * deep, fy + x * w - y * out * deep);
      }
    }
    mesh.to(fx - y * thin * foot, fy + x * thin * foot);
    const top = lens.scale(high * tall);
    const tx = cx + (at[0] + ahead[0] * toA + right[0] * toR - lens.x) * top;
    const ty = cy + (at[1] + ahead[1] * toA + right[1] * toR - lens.y) * top;
    mesh.to(tx - y * wide * top, ty + x * wide * top);
    mesh.to(tx + y * wide * top, ty - x * wide * top);
    mesh.fill(colour, TIGHT);
  };
  const around = ringOf(tiny ? 10 : lens.scale() < 50 ? 12 : 18);
  const flat = (a: number, along: number, across: number, z: number, colour: Rgb) => {
    const scale = lens.scale(z * tall);
    const mx = cx + (at[0] - lens.x) * scale;
    const my = cy + (at[1] - lens.y) * scale;
    for (const [c, s] of around) {
      const forward = (a + c * along) * scale;
      const aside = s * across * scale;
      mesh.to(mx + ahead[0] * forward + right[0] * aside, my + ahead[1] * forward + right[1] * aside);
    }
    mesh.fill(colour, TIGHT);
  };

  mesh.next(far);
  const step = Math.sin(person.stride) * 0.24 * clamp(person.pace / 0.8);
  const [trousers, coat] = [paint(person.trousers), paint(person.coat)];
  const [legs, body, sleeves] = [under(trousers, dim), under(coat, dim), under(coat, [side * 0.88, side * 0.88, side * 0.92])];
  for (const leg of SIDES) upTo(step * leg, 0.1 * leg, 0, 0, 0.08 * leg, HIPS + 0.08, 0.075, 0.1, legs);
  upTo(0, 0, HIPS - 0.08, 0, 0, SHOULDERS, 0.17, 0.2, body);
  if (!tiny) for (const arm of SIDES) upTo(-step * arm * 0.8 + 0.04, 0.27 * arm, HIPS, 0, 0.24 * arm, SHOULDERS, 0.045, 0.06, sleeves);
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
  const { left, right, top, bottom } = limitsOf(walls);
  if (Math.max(at[0], end[0]) < left || Math.min(at[0], end[0]) > right || Math.max(at[1], end[1]) < top || Math.min(at[1], end[1]) > bottom) return false;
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
