import { css, mix, rgb, under, type Rgb } from "./colour";
import type { Person } from "./crowd";
import { paintFloor, text } from "./floors";
import {
  area,
  centre,
  clamp,
  clockwise,
  crossing,
  distance,
  inset,
  isDented,
  lerp,
  normal,
  smooth,
  TURN,
  type Point,
  type Shape,
} from "./geometry";
import { BALL, filmLight, ROOMS, trackAt, type Room, type RoomId, type Solid } from "./letters";
import { yearAt, type RoomState } from "./state";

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
  height: number;
  /** Below 1 it still has some of the ground's colour. */
  strength: number;
}

/** The picture on the page and the sheets it is put together from. */
export interface Sheets {
  page: CanvasRenderingContext2D;
  /** The ground with the shadows of the rooms. */
  ground: CanvasRenderingContext2D;
  shadows: CanvasRenderingContext2D;
  /** The rooms, with nothing around them. */
  rooms: CanvasRenderingContext2D;
  /** What the ground and the rooms were last drawn for. */
  still: string;
}

export interface Scene {
  /** Stays the same until something other than the people changes. */
  still: string;
  width: number;
  height: number;
  ratio: number;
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
  return falloff(scene.night, distance(point, scene.lamp) / scene.reach);
}

let tones = { night: -1, light: DAY_LIGHT };

function falloff(night: number, far: number): Rgb {
  if (tones.night !== night) tones = { night, light: DAY_LIGHT.map((day, i) => mix(day, NIGHT_LIGHT[i], night)) };
  const [near, half, edge] = tones.light;
  const t = clamp(far);
  return t < 0.36 ? mix(near, half, t / 0.36) : mix(half, edge, (t - 0.36) / 0.64);
}

const STOPS = [0, 0.1, 0.22, 0.36, 0.52, 0.7, 0.86, 1];

/** A fill that is brightest under the lamp. */
function lampFill(g: CanvasRenderingContext2D, scene: Scene, colour: Rgb, own = 0) {
  const { lamp, reach, night } = scene;
  const fill = g.createRadialGradient(lamp[0], lamp[1], 0, lamp[0], lamp[1], reach);
  for (const stop of STOPS) {
    fill.addColorStop(stop, css(under(colour, mix(falloff(night, stop), ROOM_LIGHT, own))));
  }
  return fill;
}

/** Leaves the shape open: a fill closes it anyway, and closePath is very slow in a path with many shapes. */
function trace(g: CanvasRenderingContext2D, shape: Shape) {
  shape.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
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
  /** Has a corner that points inwards. */
  dented: boolean;
}

interface Built {
  outline: Shape;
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

const built = new Map<RoomId, { key: string; parts: Built }>();

function placer({ at, turn }: PlacedRoom) {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return ([x, y]: Point): Point => [at[0] + x * c - y * s, at[1] + x * s + y * c];
}

/** With `few`, round things get half as many corners. */
function stand(solid: Solid, place: (point: Point) => Point, few: boolean): Standing {
  const every = few && solid.shape.length > 14 ? 2 : 1;
  const shape = solid.shape.filter((_, i) => i % every === 0).map(place);
  return { solid, shape, edges: edgesOf(shape), middle: centre(shape), anchor: place(solid.anchor), dented: isDented(shape) };
}

function build(room: Room, placed: PlacedRoom, state: RoomState, few: boolean): Built {
  const { top, right } = state.plot;
  const key = `${few} ${placed.at} ${placed.turn.toFixed(4)} ${room.id === "L" ? `${top} ${right}` : ""}`;
  const known = built.get(room.id);
  if (known?.key === key) return known.parts;

  const place = placer(placed);
  const outline = room.outline(state).map(place);
  const inside = inset(outline, room.thickness);
  const parts: Built = {
    outline,
    inside,
    outer: edgesOf(outline, 1.7),
    inner: edgesOf(inside, 1.7, true),
    furniture: ((few && room.sketch) || room.furniture).map((solid) => stand(solid, place, few)),
  };
  built.set(room.id, { key, parts });
  return parts;
}

/** The walls of all rooms, for the people who walk around them. */
export const wallsOf = (rooms: PlacedRoom[], state: RoomState): Shape[] =>
  rooms.map((placed) => ROOMS[placed.id].outline(state).map(placer(placed)));

/* Faces: everything upright, drawn from far to near */

interface Face {
  far: number;
  path: Shape;
  /** One colour, or several that go over into each other on the way between two points. */
  colours: Rgb[];
  from?: Point;
  to?: Point;
}

function paintFaces(g: CanvasRenderingContext2D, faces: Face[]) {
  faces.sort((a, b) => b.far - a.far);
  for (const { path, colours, from, to } of faces) {
    const [first] = colours;
    let fill: string | CanvasGradient = css(first);
    if (from && to && colours.some((other) => Math.abs(first[0] - other[0]) + Math.abs(first[2] - other[2]) > 5)) {
      const slope = g.createLinearGradient(from[0], from[1], to[0], to[1]);
      colours.forEach((stop, i) => slope.addColorStop(i / (colours.length - 1), css(stop)));
      fill = slope;
    }
    g.fillStyle = fill;
    g.beginPath();
    traceLarger(g, path);
    g.fill();
  }
}

/** Traces a face a little larger than it is, or the ground would shine through where two of them meet. */
function traceLarger(g: CanvasRenderingContext2D, shape: Shape) {
  const by = area(shape) < 0 ? -0.4 : 0.4;
  let before = normal(shape[shape.length - 1], shape[0]);
  shape.forEach((point, i) => {
    const after = normal(point, shape[(i + 1) % shape.length]);
    const k = by / Math.max(0.5, 1 + before[0] * after[0] + before[1] * after[1]);
    const x = point[0] + (before[0] + after[0]) * k;
    const y = point[1] + (before[1] + after[1]) * k;
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
    before = after;
  });
}

/** Only sides that face the point below the camera can be seen. */
const visible = (edge: Edge, lens: Lens) =>
  edge.out[0] * (lens.x - edge.a[0]) + edge.out[1] * (lens.y - edge.a[1]) > 0;

const upright = (lens: Lens, { a, b }: Edge, from: number, to: number): Shape => [
  lens.toScreen(a, from),
  lens.toScreen(b, from),
  lens.toScreen(b, to),
  lens.toScreen(a, to),
];

/** The direction from one point to another, one step long. */
function direction(from: Point, to: Point): Point {
  const d = distance(from, to) || 1;
  return [(to[0] - from[0]) / d, (to[1] - from[1]) / d];
}

/** 1 when a wall looks straight at the lamp, 0 when it looks away. */
function facing(at: Point, out: Point, lamp: Point): number {
  const [x, y] = direction(at, lamp);
  return Math.max(0, out[0] * x + out[1] * y);
}

/** Where the shadow of the top falls. */
function tipOf(shape: Shape, height: number, lamp: Point, lampHeight: number): Point[] {
  const k = height / (lampHeight - height);
  return shape.map(([x, y]) => [x + (x - lamp[0]) * k, y + (y - lamp[1]) * k]);
}

/** Adds the shadow of thin walls along an outline: a strip from each piece to where its top falls. */
function traceStrips(g: CanvasRenderingContext2D, lens: Lens, shape: Shape, tip: Shape) {
  shape.forEach((point, i) => {
    const next = (i + 1) % shape.length;
    trace(g, clockwise([point, shape[next], tip[next], tip[i]]).map((p) => lens.toScreen(p)));
  });
}

/**
 * One outline around a thing without dents that is pulled away from a point, from `near` to `far`.
 * Shadows are pulled away from the lamp, and tall things from the point below the camera.
 */
function pulled(shape: Shape, from: Point, near: Shape, far: Shape): Shape {
  const away = shape.map((point, i) => {
    const out = normal(point, shape[(i + 1) % shape.length]);
    return out[0] * (point[0] - from[0]) + out[1] * (point[1] - from[1]) > 0;
  });
  return shape.flatMap((_, i) => {
    const before = away[(i || shape.length) - 1];
    if (before === away[i]) return [before ? far[i] : near[i]];
    return before ? [far[i], near[i]] : [near[i], far[i]];
  });
}

/* The scene */

export function drawScene(sheets: Sheets, scene: Scene) {
  const { page } = sheets;
  const { ratio, width, height } = scene;
  page.setTransform(ratio, 0, 0, ratio, 0, 0);

  const rooms = scene.rooms.filter((room) => room.up > 0.01);
  if (rooms.length) {
    if (sheets.still !== scene.still) drawRooms(sheets, scene, rooms);
    page.drawImage(sheets.ground.canvas, 0, 0, width, height);
    if (scene.crowd > 0.01) drawPeople(page, scene, rooms);
    page.drawImage(sheets.rooms.canvas, 0, 0, width, height);
  } else {
    page.fillStyle = lampFill(page, scene, scene.ground);
    page.fillRect(0, 0, width, height);
  }
  sheets.still = scene.still;
  if (scene.blocks.length) drawBlocks(page, scene);
}

/** A sinking room takes on the colour of the ground. */
const solidity = (room: PlacedRoom) => smooth(room.up * 1.6);

const wallOf = ({ id, up, lift }: PlacedRoom) => ROOMS[id].wall * up * (1 + lift * 0.4);

const shadowTone = (night: number) => mix(DAY_SHADOW, NIGHT_SHADOW, night);

/** Draws the ground and the rooms on their own sheets. People fit in between: they never stand in front of a wall. */
function drawRooms({ ground, shadows, rooms: g }: Sheets, scene: Scene, rooms: PlacedRoom[]) {
  const { lens, state, time, night, lampHeight, width, height, ratio } = scene;
  const lamp = lens.toWorld(scene.lamp);
  const few = lens.scale() < TINY;
  const parts = rooms.map((placed) => {
    const room = ROOMS[placed.id];
    const place = placer(placed);
    const shell = build(room, placed, state, few);
    const moving = room.moving?.(state, time).map((solid) => stand(solid, place, few)) ?? [];
    return { placed, room, place, shell, furniture: [...shell.furniture, ...moving], wall: wallOf(placed) };
  });

  // Shadows have a sheet of their own, so they don't add up where they overlap.
  shadows.setTransform(ratio, 0, 0, ratio, 0, 0);
  shadows.fillStyle = "#ffffff";
  shadows.fillRect(0, 0, width, height);
  shadows.fillStyle = css(under([255, 255, 255], shadowTone(night)));
  for (const { placed, shell, furniture, wall } of parts) {
    shadows.beginPath();
    traceStrips(shadows, lens, shell.outline, tipOf(shell.outline, wall, lamp, lampHeight));
    for (const { solid, shape, dented } of furniture) {
      if (solid.base) continue;
      const tip = tipOf(shape, solid.height * placed.up, lamp, lampHeight);
      if (dented) traceStrips(shadows, lens, shape, tip);
      trace(shadows, (dented ? tip : pulled(shape, lamp, shape, tip)).map((point) => lens.toScreen(point)));
    }
    shadows.fill();
  }
  const paintShadows = (g: CanvasRenderingContext2D) => {
    g.globalCompositeOperation = "multiply";
    g.drawImage(shadows.canvas, 0, 0, width, height);
    g.globalCompositeOperation = "source-over";
  };

  ground.setTransform(ratio, 0, 0, ratio, 0, 0);
  ground.fillStyle = lampFill(ground, scene, scene.ground);
  ground.fillRect(0, 0, width, height);
  paintShadows(ground);

  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, width, height);
  for (const { placed, room, shell } of parts) {
    g.save();
    g.beginPath();
    trace(g, shell.outline.map((point) => lens.toScreen(point)));
    g.clip();
    paintGround(g, scene, placed, room);
    if (placed.id === "C") paintFilm(g, scene, placed);
    paintCorners(g, scene, shell.inside);
    paintShadows(g);
    g.restore();
  }

  const faces: Face[] = [];
  for (const { placed, room, shell, furniture, wall } of parts) {
    const own = placed.lit;
    const strength = solidity(placed);
    const tone = (colour: Rgb, at: Point, own: number) =>
      under(mix(scene.ground, colour, strength), mix(lightAt(scene, at), ROOM_LIGHT, own));

    const wallFaces = (edges: Edge[], bounce: Rgb, own: number) => {
      const lit = mix(WALL_LIT, WALL_LIT_NIGHT, night * 0.85 * (1 - own));
      const shade = mix(mix(WALL_SHADE, WALL_SHADE_NIGHT, night * 0.85 * (1 - own)), bounce, 0.24);
      for (const edge of edges) {
        if (!visible(edge, lens)) continue;
        const path = upright(lens, edge, 0, wall);
        const at = (point: Point, corner: Point) =>
          tone(mix(shade, lit, smooth(facing(point, edge.out, lamp) * 1.45)), corner, own);
        const colours = [at(edge.a, path[0]), at(edge.b, path[1])];
        faces.push({ far: distance(edge.middle, [lens.x, lens.y]), path, colours, from: path[0], to: path[1] });
      }
    };
    wallFaces(shell.outer, scene.ground, 0);
    wallFaces(shell.inner, room.floor, own * 0.85);

    for (const { solid, shape, edges, middle, anchor, dented } of furniture) {
      const height = solid.height * placed.up;
      const far = distance(anchor, [lens.x, lens.y]) - solid.order * 0.01;
      const screen = lens.toScreen(middle, height);
      const shadowed = !solid.glows && inShadow(middle, height, shell.outline, wall, lamp, lampHeight);
      const dark = shadowed ? mix(FULL_LIGHT, shadowTone(night), 0.85 * (1 - own * 0.6)) : FULL_LIGHT;
      const paint = (colour: Rgb): Rgb =>
        solid.glows
          ? mix(scene.ground, colour, strength)
          : tone(under(mix(colour, NIGHT, night * 0.3 * (1 - own)), dark), screen, own * 0.9);
      const side = (at: Point, out: Point) => paint(mix(solid.side, solid.top, 0.55 * facing(at, out, lamp)));

      const top = shape.map((point) => lens.toScreen(point, height));
      const feet = shape.map((point) => lens.toScreen(point, solid.base * placed.up));
      const size = distance(top[0], screen);
      const flat = distance(top[0], feet[0]) < 1.2;
      if (!dented && (flat || (shape.length > 6 && size < 24))) {
        // Small on the screen: one face is enough for all sides.
        const [x, y] = direction(middle, [lens.x, lens.y]);
        faces.push({
          far,
          path: pulled(shape, [lens.x, lens.y], feet, top),
          colours: (flat ? [[x, y]] : [[-y, x], [x, y], [y, -x]]).map(([i, j]) => side(middle, [i, j])),
          from: [screen[0] - y * size, screen[1] + x * size],
          to: [screen[0] + y * size, screen[1] - x * size],
        });
      } else {
        edges.forEach((edge, i) => {
          if (!visible(edge, lens)) return;
          const next = (i + 1) % shape.length;
          faces.push({ far, path: [feet[i], feet[next], top[next], top[i]], colours: [side(edge.middle, edge.out)] });
        });
      }
      faces.push({ far: far - 0.001, path: top, colours: [paint(solid.top)] });
    }
  }
  paintFaces(g, faces);

  for (const { placed, shell, wall } of parts) {
    const top = mix(WALL_TOP, WALL_TOP_NIGHT, night * 0.8);
    g.fillStyle = lampFill(g, scene, mix(scene.ground, top, solidity(placed)));
    g.beginPath();
    trace(g, shell.outline.map((point) => lens.toScreen(point, wall)));
    trace(g, shell.inside.map((point) => lens.toScreen(point, wall)));
    g.fill("evenodd");
  }

  const dusk = smooth((night - 0.35) * 1.6);
  for (const { placed, place, room, shell, wall } of parts) {
    if (placed.id === "U") paintBall(g, scene, placed, place(trackAt(state.story)));
    const glows = (room.glows?.(state, time) ?? [])
      .map((glow) => ({ ...glow, on: Math.max(placed.lit, glow.off ? 0 : lerp(glow.day ?? 0, 1, dusk)) }))
      .filter(({ on }) => on > 0.02);
    if (!glows.length) continue;
    g.save();
    g.beginPath();
    trace(g, shell.outline.map((point) => lens.toScreen(point, wall)));
    g.clip();
    g.globalCompositeOperation = "screen";
    for (const glow of glows) {
      const [x, y] = lens.toScreen(place(glow.at), glow.z);
      const radius = glow.radius * lens.scale(glow.z);
      const fill = g.createRadialGradient(x, y, 0, x, y, radius);
      const strength = glow.strength * glow.on * solidity(placed);
      fill.addColorStop(0, css(glow.colour, strength));
      fill.addColorStop(0.45, css(glow.colour, strength * 0.38));
      fill.addColorStop(1, css(glow.colour, 0));
      g.fillStyle = fill;
      g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    g.restore();
  }
}

/* People */

interface Walker {
  person: Person;
  at: Point;
  /** 0 is flat on the ground, 1 is standing. */
  up: number;
  height: number;
}

const HEAD = 1.62;
const SHOULDERS = 1.36;
const HIPS = 0.8;
/** From this high up, real heights make people near the edge look as if they lie down. */
const LEAN = 0.5;

function peopleIn({ people, crowd, lens, width, height }: Scene): Walker[] {
  return people.flatMap((person) => {
    const up = smooth(crowd * person.shown);
    const [x, y] = lens.toScreen(person.at);
    const edge = lens.scale() * 4;
    if (up < 0.02 || x < -edge || y < -edge || x > width + edge || y > height + edge) return [];
    return [{ person, at: person.at, up, height: HEAD * person.size * up }];
  });
}

/** A place next to somebody: `ahead` where they look, `side` to their right, `z` above the ground. */
const beside = ({ person: { at, angle, size } }: Walker, ahead: number, side: number): Point => {
  const [c, s] = [Math.cos(angle) * size, Math.sin(angle) * size];
  return [at[0] + ahead * c - side * s, at[1] + ahead * s + side * c];
};

function shadowOf({ person: { at, size }, up }: Walker, lens: Lens, lamp: Point, lampHeight: number): Shape {
  const d = distance(at, lamp) || 1;
  const away: Point = [(at[0] - lamp[0]) / d, (at[1] - lamp[1]) / d];
  const point = (z: number, side: number, extra = 0): Point => {
    const k = (z * size * up) / (lampHeight - z * size * up);
    const w = side * size * (1 + k);
    return lens.toScreen([at[0] + away[0] * (d * k + extra) - away[1] * w, at[1] + away[1] * (d * k + extra) + away[0] * w]);
  };
  return clockwise([
    point(0, -0.12, -0.08),
    point(HIPS, -0.18),
    point(SHOULDERS, -0.24),
    point(HEAD, -0.15),
    point(HEAD, -0.09, 0.14),
    point(HEAD, 0.09, 0.14),
    point(HEAD, 0.15),
    point(SHOULDERS, 0.24),
    point(HIPS, 0.18),
    point(0, 0.12, -0.08),
  ]);
}

function drawPeople(g: CanvasRenderingContext2D, scene: Scene, rooms: PlacedRoom[]) {
  const { lens, night, lampHeight } = scene;
  const lamp = lens.toWorld(scene.lamp);
  const people = peopleIn(scene);

  // Darken keeps their shadows from adding up with those of the rooms.
  g.globalCompositeOperation = "darken";
  g.fillStyle = lampFill(g, scene, under(scene.ground, shadowTone(night)));
  g.beginPath();
  for (const person of people) trace(g, shadowOf(person, lens, lamp, lampHeight));
  g.fill();
  paintTorches(g, scene, people);
  g.globalCompositeOperation = "source-over";

  const walls = wallsOf(rooms, scene.state);
  const faces: Face[] = [];
  for (const person of people) {
    const covered = walls.some((wall, i) => inShadow(person.at, person.height, wall, wallOf(rooms[i]), lamp, lampHeight));
    addPerson(faces, scene, person, lamp, covered);
  }
  paintFaces(g, faces);
}

function addPerson(faces: Face[], scene: Scene, walker: Walker, lamp: Point, covered: boolean) {
  const { lens, night, ground } = scene;
  const { person, at, up } = walker;
  const far = distance(at, [lens.x, lens.y]);
  const shade = covered ? mix(FULL_LIGHT, shadowTone(night), 0.85) : FULL_LIGHT;
  const light = under(mix(lightAt(scene, lens.toScreen(at)), ROOM_LIGHT, night * 0.18), shade);
  const paint = (colour: Rgb): Rgb => under(mix(ground, mix(colour, NIGHT, night * 0.22), up), light);
  const add = (order: number, path: Shape, colour: Rgb) => faces.push({ far: far + order * 0.001, path, colours: [colour] });

  // The camera is above the middle, so what shows of a body is the side that faces the middle.
  const lean: Point = far > 0.01 ? [(at[0] - lens.x) / far, (at[1] - lens.y) / far] : [0, 1];
  const side = 0.62 + 0.38 * facing(at, [-lean[0], -lean[1]], lamp);
  const dim: Rgb = [side, side, lerp(side, 1, 0.25)];
  const upTo = (from: Point, low: number, to: Point, high: number, thin: number, wide: number): Shape => {
    const at = ([x, y]: Point, z: number, w: number) => lens.toScreen([x - lean[1] * w, y + lean[0] * w], z * LEAN * person.size * up);
    return [at(from, low, -thin), at(from, low, thin), at(to, high, wide), at(to, high, -wide)];
  };
  // Nobody can count the arms and corners of somebody who is a few pixels wide.
  const tiny = lens.scale() < TINY;
  const sides = tiny ? 6 : 10;
  const flat = (ahead: number, along: number, across: number, z: number): Shape =>
    Array.from({ length: sides }, (_, i) => {
      const angle = (TURN * i) / sides;
      return lens.toScreen(beside(walker, ahead + Math.cos(angle) * along, Math.sin(angle) * across), z * LEAN * person.size * up);
    });

  const step = Math.sin(person.stride) * 0.24 * clamp(person.pace / 0.8);
  for (const leg of [-1, 1]) {
    const foot = beside(walker, step * leg, 0.1 * leg);
    const hip = beside(walker, 0, 0.08 * leg);
    add(4, upTo(foot, 0, hip, HIPS + 0.08, 0.075, 0.1), under(paint(person.trousers), dim));
  }
  add(3, upTo(at, HIPS - 0.08, at, SHOULDERS, 0.17, 0.2), under(paint(person.coat), dim));
  for (const arm of tiny ? [] : [-1, 1]) {
    const hand = beside(walker, -step * arm * 0.8 + 0.04, 0.27 * arm);
    add(2, upTo(hand, HIPS, beside(walker, 0, 0.24 * arm), SHOULDERS, 0.045, 0.06), under(paint(person.coat), [side * 0.88, side * 0.88, side * 0.92]));
  }
  add(1, flat(0, 0.15, 0.29, SHOULDERS), paint(person.coat));
  add(0, flat(0.03, 0.15, 0.13, HEAD), paint(person.hair));
}

let torchlight: HTMLCanvasElement | null = null;

function paintTorches(g: CanvasRenderingContext2D, scene: Scene, people: Walker[]) {
  const on = smooth((scene.night - 0.35) * 1.6);
  if (on < 0.02 || !people.length) return;
  if (!torchlight) {
    torchlight = document.createElement("canvas");
    torchlight.width = torchlight.height = 128;
    const c = torchlight.getContext("2d");
    if (!c) return;
    const fill = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    fill.addColorStop(0, "rgba(255,206,128,0.75)");
    fill.addColorStop(0.25, "rgba(255,190,110,0.36)");
    fill.addColorStop(1, "rgba(255,180,100,0)");
    c.fillStyle = fill;
    c.fillRect(0, 0, 128, 128);
  }
  g.globalCompositeOperation = "screen";
  const radius = 1.5 * scene.lens.scale();
  for (const walker of people) {
    if (!walker.person.torch) continue;
    const [x, y] = scene.lens.toScreen(beside(walker, 0.75, 0.1));
    g.globalAlpha = on * walker.up;
    g.drawImage(torchlight, x - radius, y - radius, radius * 2, radius * 2);
  }
  g.globalAlpha = 1;
}

/** True when a wall stands between the lamp and the top of a thing. */
function inShadow(at: Point, height: number, walls: Shape, wall: number, lamp: Point, lampHeight: number) {
  return walls.some((a, i) => {
    const t = crossing(at, lamp, a, walls[(i + 1) % walls.length]);
    return t > 0 && height + (lampHeight - height) * t < wall;
  });
}

function paintGround(g: CanvasRenderingContext2D, scene: Scene, placed: PlacedRoom, room: Room) {
  const { lens, ratio, state, font } = scene;
  const strength = solidity(placed);
  g.fillStyle = css(mix(scene.ground, room.floor, strength));
  g.fillRect(0, 0, scene.width, scene.height);

  g.save();
  const scale = lens.scale();
  const [x, y] = lens.toScreen(placed.at);
  const c = Math.cos(placed.turn) * scale * ratio;
  const s = Math.sin(placed.turn) * scale * ratio;
  g.setTransform(c, s, -s, c, x * ratio, y * ratio);
  g.globalAlpha = strength;
  paintFloor(g, placed.id, state, font);
  g.restore();

  g.globalCompositeOperation = "multiply";
  g.fillStyle = lampFill(g, scene, [255, 255, 255], placed.lit * 0.9);
  g.fillRect(0, 0, scene.width, scene.height);
  g.globalCompositeOperation = "source-over";
}

/** The film throws its light back over the seats. */
function paintFilm(g: CanvasRenderingContext2D, scene: Scene, placed: PlacedRoom) {
  const on = Math.max(placed.lit, clamp(scene.night * 2)) * solidity(placed);
  if (on < 0.02) return;
  const place = placer(placed);
  g.globalCompositeOperation = "screen";
  g.fillStyle = css(filmLight(scene.state.film, scene.time), 0.42 * on);
  g.beginPath();
  trace(
    g,
    ([[1.1, -1.5], [1.1, 1.5], [-5, 4.3], [-5, -4.3]] as const).map((point) => scene.lens.toScreen(place(point))),
  );
  g.fill();
  g.globalCompositeOperation = "source-over";
}

/** A little less light where the floor meets the walls. */
function paintCorners(g: CanvasRenderingContext2D, scene: Scene, inside: Shape) {
  const scale = scene.lens.scale();
  g.strokeStyle = `rgba(14,20,52,${0.09 + scene.night * 0.08})`;
  g.lineJoin = "miter";
  for (const width of [0.95, 0.45]) {
    g.lineWidth = width * scale;
    g.beginPath();
    trace(g, inside.map((point) => scene.lens.toScreen(point)));
    g.closePath();
    g.stroke();
  }
}

function paintBall(g: CanvasRenderingContext2D, scene: Scene, placed: PlacedRoom, at: Point) {
  const { lens, lamp, state, font } = scene;
  const strength = solidity(placed);
  const height = BALL.height * placed.up;
  const [x, y] = lens.toScreen(at, height);
  const radius = BALL.radius * lens.scale(height) * strength;
  if (radius < 1) return;

  const light = mix(lightAt(scene, [x, y]), ROOM_LIGHT, Math.max(placed.lit, scene.night * 0.5));
  const colour = under(mix(scene.ground, BALL_RED, strength), light);
  const reach = distance([x, y], lamp) + radius * 3;
  const hx = x + ((lamp[0] - x) / reach) * radius * 0.55;
  const hy = y + ((lamp[1] - y) / reach) * radius * 0.55;
  const fill = g.createRadialGradient(hx, hy, radius * 0.05, x, y, radius);
  fill.addColorStop(0, css(mix(colour, [255, 255, 255], 0.34)));
  fill.addColorStop(0.5, css(colour));
  fill.addColorStop(1, css(under(colour, [0.66, 0.62, 0.74])));
  g.fillStyle = fill;
  g.beginPath();
  g.arc(x, y, radius, 0, TURN);
  g.fill();

  g.fillStyle = "#ffffff";
  g.globalAlpha = strength;
  text(g, String(yearAt(state.story)), x, y + radius * 0.04, radius * 0.72, font);
  g.globalAlpha = 1;
}

function drawBlocks(g: CanvasRenderingContext2D, scene: Scene) {
  const { blockLens: lens, blockLampHeight, lamp, night } = scene;
  const standing = scene.blocks.map((block) => ({
    block,
    feet: block.shapes.map((shape) => shape.map((point) => lens.toWorld(point, block.height))),
  }));

  g.globalCompositeOperation = "multiply";
  g.fillStyle = css(under([255, 255, 255], shadowTone(night)));
  g.beginPath();
  for (const { block, feet } of standing) {
    for (const shape of feet) {
      const tip = tipOf(shape, block.height, lamp, blockLampHeight);
      traceStrips(g, lens, shape, tip);
      trace(g, clockwise(shape));
      trace(g, clockwise(tip));
    }
  }
  g.fill();
  g.globalCompositeOperation = "source-over";

  const faces: Face[] = [];
  for (const { block, feet } of standing) {
    const lit = mix(scene.ground, mix(BLOCK_LIT, BLOCK_LIT_NIGHT, night * 0.85), 0.9 * block.strength);
    const shade = mix(scene.ground, mix(BLOCK_SHADE, WALL_SHADE_NIGHT, night * 0.85), 0.76 * block.strength);
    for (const shape of feet) {
      for (const edge of edgesOf(shape, 90)) {
        if (!visible(edge, lens)) continue;
        const path = upright(lens, edge, 0, block.height);
        const at = (point: Point, corner: Point) =>
          under(mix(shade, lit, smooth(facing(point, edge.out, lamp) * 1.45)), mix(lightAt(scene, corner), ROOM_LIGHT, night * 0.4));
        const colours = [at(edge.a, path[0]), at(edge.b, path[1])];
        faces.push({ far: distance(edge.middle, [lens.x, lens.y]), path, colours, from: path[0], to: path[1] });
      }
    }
  }
  paintFaces(g, faces);

  for (const { shapes, strength } of scene.blocks) {
    g.fillStyle = lampFill(g, scene, mix(scene.ground, mix(WALL_TOP, WALL_TOP_NIGHT, night * 0.3), strength), night * 0.55);
    g.beginPath();
    for (const shape of shapes) trace(g, shape);
    g.fill();
  }
}
