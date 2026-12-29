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
  smooth,
  triangles,
  TURN,
  type Point,
  type Shape,
} from "./geometry";
import { BALL, filmLight, ROOM_IDS, ROOMS, trackAt, type RoomId, type Solid } from "./letters";
import { Mesh, type FloorPicture, type Ink, type Painter, type Part } from "./paint";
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
const BALL_RED = rgb("#e0262b");

/** With fewer pixels than this for one step on the floor plan, small details can't be seen. */
const TINY = 24;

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
  middle: Point;
}

interface Standing {
  solid: Solid;
  shape: Shape;
  edges: Edge[];
  middle: Point;
  anchor: Point;
}

interface Built {
  key: string;
  /** The outline on the floor plan of the room, and where it stands. */
  plan: Shape;
  outline: Shape;
  parts: number[];
  inside: Shape;
  outer: Edge[];
  inner: Edge[];
  furniture: Standing[];
}

function edgesOf(shape: Shape, longest = Infinity, inwards = false): Edge[] {
  return shape.flatMap((from, i) => {
    const to = shape[(i + 1) % shape.length];
    const n = normal(from, to);
    const out: Point = inwards ? [-n[0], -n[1]] : n;
    const parts = Math.max(1, Math.ceil(distance(from, to) / longest));
    return Array.from({ length: parts }, (_, part) => {
      const a = along(from, to, part / parts);
      const b = along(from, to, (part + 1) / parts);
      return { a, b, out, middle: along(a, b, 0.5) };
    });
  });
}

const along = (a: Point, b: Point, t: number): Point => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

/** Every room once for a look from close by, and once with fewer details. */
const built = new Map<string, Built>();

function placer({ at, turn }: PlacedRoom) {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return ([x, y]: Point): Point => [at[0] + x * c - y * s, at[1] + x * s + y * c];
}

/** With `few`, round things get half as many corners. */
function stand(solid: Solid, place: (point: Point) => Point, few: boolean): Standing {
  const every = few && solid.shape.length > 14 ? 2 : 1;
  const shape = solid.shape.filter((_, i) => i % every === 0).map(place);
  return { solid, shape, edges: edgesOf(shape), middle: centre(shape), anchor: place(solid.anchor) };
}

function build(placed: PlacedRoom, state: RoomState, few: boolean): Built {
  const room = ROOMS[placed.id];
  const { top, right } = state.plot;
  const name = `${room.id} ${few}`;
  const key = `${placed.at} ${placed.turn.toFixed(4)} ${room.id === "L" ? `${top} ${right}` : ""}`;
  const known = built.get(name);
  if (known?.key === key) return known;

  const place = placer(placed);
  const plan = room.outline(state);
  const outline = plan.map(place);
  const inside = inset(outline, room.thickness);
  const parts: Built = {
    key,
    plan,
    outline,
    parts: triangles(plan),
    inside,
    outer: edgesOf(outline, 1.7),
    inner: edgesOf(inside, 1.7, true),
    furniture: ((few && room.sketch) || room.furniture).map((solid) => stand(solid, place, few)),
  };
  built.set(name, parts);
  return parts;
}

/** The walls of all rooms, for the people who walk around them. */
export const wallsOf = (rooms: PlacedRoom[], state: RoomState): Shape[] =>
  rooms.map((placed) => build(placed, state, true).outline);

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
    const a = colour(edge.a, smooth(facing(edge.a, edge.out, lamp) * 1.45));
    const b = colour(edge.b, smooth(facing(edge.b, edge.out, lamp) * 1.45));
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
function addStrips(mesh: Mesh, lens: Lens, shape: Shape, tip: (point: Point) => Point, of: Rgb) {
  const ink = { grow: Mesh.soft };
  // It starts a hair away from the lamp, or its soft edge would show in front of the lit side of the wall.
  const hair = (2 * Mesh.soft) / lens.scale();
  const line = shape.map((foot): [Point, Point] => {
    const end = tip(foot);
    return [along(foot, end, Math.min(1, hair / (distance(foot, end) || 1))), end];
  });
  let [a, end] = line[line.length - 1];
  for (const [b, next] of line) {
    mesh.see(lens, a);
    mesh.see(lens, b);
    mesh.see(lens, next);
    mesh.see(lens, end);
    mesh.fill(of, ink);
    [a, end] = [b, next];
  }
}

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

  paint.begin({ width, height, above, lamp, reach, falloff: falloff(night), shadow: shadowTone(night) });
  paint.shadows([rooms.shadows, ...(people ? [people.shadows] : []), ...(blocks ? [blocks.shadows] : [])]);
  paint.ground(ground);
  if (people) {
    paint.glow(people.torches, 0.25, 0.48);
    paint.shapes(people.bodies);
  }
  // People never stand in front of a wall, so the rooms cover them.
  for (const { id, part, ...ink } of rooms.floors) paint.floor(part, { picture: floorPicture(paint, scene, id), ...ink });
  paint.shapes(rooms.solids);
  if (rooms.year[1] < rooms.year[2]) paint.label(rooms.year, floorPicture(paint, scene, "U"));
  paint.glow(rooms.glows, 0.45, 0.38);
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

const wallOf = ({ id, up, lift }: PlacedRoom) => ROOMS[id].wall * up * (1 + lift * 0.4);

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

  const shadows = mesh.part(() => {
    const ink = { grow: Mesh.soft };
    for (const { placed, shell, furniture, wall } of parts) {
      addStrips(mesh, lens, shell.outline, shadowAt(wall, lamp, lampHeight), OF_ROOMS);
      for (const { solid, shape } of furniture) {
        if (solid.base) continue;
        const tip = shadowAt(solid.height * placed.up, lamp, lampHeight);
        pull(shape, lamp, (corner, moves) => mesh.see(lens, moves ? tip(corner) : corner));
        mesh.fill(OF_ROOMS, ink);
      }
    }
  });

  const floors = parts.map(({ placed, shell }) => {
    const strength = solidity(placed);
    const colour = mix(scene.ground, ROOMS[placed.id].floor, strength);
    const own = placed.lit * 0.9;
    return {
      id: placed.id,
      part: mesh.part(() => mesh.shape(seen(shell.outline), colour, { own, parts: shell.parts, on: shell.plan })),
      strength,
      film: filmLight(state.film, time),
      filmStrength: placed.id === "C" ? 0.42 * Math.max(placed.lit, clamp(night * 2)) * strength : 0,
    };
  });

  const solids = mesh.part(() => {
    // A little less light where the floor meets the walls.
    for (const { shell } of parts) {
      for (const width of [0.475, 0.225]) {
        mesh.band(seen(shell.inside), seen(inset(shell.inside, width)), [14, 20, 52], { alpha: 0.09 + night * 0.08 });
      }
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
        mesh.glow(walls, lens.toScreen(place(at), z), radius * lens.scale(z), colour, strength * on * solidity(placed), shell.parts);
      }
    }
  });
  return { still: scene.still, shadows, floors, solids, year, glows };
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
  const side = (at: Point, out: Point) => paint(mix(solid.side, solid.top, 0.55 * facing(at, out, lamp)));

  mesh.next(distance(anchor, eye) - solid.order * 0.01);
  const corner = lens.toScreen(shape[0], height);
  const size = distance(corner, screen);
  const flat = distance(corner, lens.toScreen(shape[0], base)) < 1.2;
  if (flat || (shape.length > 6 && size < 24)) {
    // Small on the screen: one face is enough for all sides.
    const [x, y] = direction(middle, eye);
    const front = side(middle, [x, y]);
    const [left, right] = flat ? [front, front] : [side(middle, [-y, x]), side(middle, [y, -x])];
    const colours: Rgb[] = [];
    pull(shape, eye, (corner, moves) => {
      mesh.see(lens, corner, moves ? height : base);
      if (flat) return;
      const across = ((corner[0] - middle[0]) * y - (corner[1] - middle[1]) * x) / (distance(shape[0], middle) || 1);
      colours.push(across < 0 ? mix(front, left, Math.min(1, -across)) : mix(front, right, Math.min(1, across)));
    });
    mesh.fill(flat ? front : colours, SNUG);
  } else {
    for (const edge of edges) {
      if (!visible(edge, lens)) continue;
      trace(mesh, lens, edge.a, edge.b, base, height);
      mesh.fill(side(edge.middle, edge.out), SNUG);
    }
  }
  for (const corner of shape) mesh.see(lens, corner, height);
  mesh.fill(paint(solid.top), SNUG);
}

/* People */

interface Walker {
  person: Person;
  at: Point;
  /** One step ahead of them, and one to their right. */
  ahead: Point;
  right: Point;
  /** 0 is flat on the ground, 1 is standing. */
  up: number;
  height: number;
}

const HEAD = 1.62;
const SHOULDERS = 1.36;
const HIPS = 0.8;
/** From this high up, real heights make people near the edge look as if they lie down. */
const LEAN = 0.5;
const TORCH = rgb("#ffc474");

function peopleIn({ people, crowd, lens, width, height, above }: Scene): Walker[] {
  const edge = lens.scale() * 4;
  return people.flatMap((person) => {
    const { at, angle, size } = person;
    const up = smooth(crowd * person.shown);
    const [x, y] = lens.toScreen(at);
    if (up < 0.02 || x < -edge || y < -above - edge || x > width + edge || y > height - above + edge) return [];
    const [c, s] = [Math.cos(angle) * size, Math.sin(angle) * size];
    return [{ person, at, ahead: [c, s], right: [-s, c], up, height: HEAD * size * up }];
  });
}

/** A place next to somebody: so far ahead of them, and so far to their right. */
const beside = ({ at, ahead, right }: Walker, a: number, r: number): Point => [
  at[0] + ahead[0] * a + right[0] * r,
  at[1] + ahead[1] * a + right[1] * r,
];

/** The outline of a shadow from the feet to the head: height, half of its width there, and a little extra length. */
const SHADOW = [[0, 0.12, -0.08], [HIPS, 0.18, 0], [SHOULDERS, 0.24, 0], [HEAD, 0.15, 0], [HEAD, 0.09, 0.14]] as const;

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
  mesh.fill(OF_PEOPLE, { grow: Mesh.soft });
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
      loose.glow(box(...at, radius * 2, radius * 2), at, radius, TORCH, 0.75 * dusk * walker.up);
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
  const [x, y]: Point = far > 0.01 ? [(at[0] - lens.x) / far, (at[1] - lens.y) / far] : [0, 1];
  const side = 0.62 + 0.38 * facing(at, [-x, -y], lamp);
  const dim: Rgb = [side, side, lerp(side, 1, 0.25)];
  const upTo = (from: Point, low: number, to: Point, high: number, thin: number, wide: number, colour: Rgb) => {
    const add = (point: Point, z: number, w: number) => mesh.see(lens, [point[0] - y * w, point[1] + x * w], z * tall);
    add(from, low, -thin);
    add(from, low, thin);
    add(to, high, wide);
    add(to, high, -wide);
    mesh.fill(colour, SNUG);
  };
  // Nobody can count the arms and corners of somebody who is a few pixels wide.
  const tiny = lens.scale() < TINY;
  const sides = tiny ? 6 : 10;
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
      40,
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
        addStrips(loose, lens, shape, tip, OF_BLOCKS);
        for (const corner of shape) loose.see(lens, corner);
        loose.fill(OF_BLOCKS, { parts: parts?.[i] });
        for (const corner of shape) loose.see(lens, tip(corner));
        loose.fill(OF_BLOCKS, { grow: Mesh.soft, parts: parts?.[i] });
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
          addWall(loose, lens, edgesOf(shape, 90), height, lamp, (at, bright) =>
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
