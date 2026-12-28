import { css, mix, rgb, under, type Rgb } from "./colour";
import { paintFloor, text } from "./floors";
import {
  centre,
  clamp,
  clockwise,
  crossing,
  distance,
  inset,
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

export interface Scene {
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

/** Light gets weaker with the distance from the lamp. */
function lightAt(scene: Scene, point: Point): Rgb {
  return falloff(scene.night, distance(point, scene.lamp) / scene.reach);
}

function falloff(night: number, far: number): Rgb {
  const [near, half, edge] = DAY_LIGHT.map((day, i) => mix(day, NIGHT_LIGHT[i], night));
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

function stand(solid: Solid, place: (point: Point) => Point): Standing {
  const shape = solid.shape.map(place);
  return { solid, shape, edges: edgesOf(shape), middle: centre(shape), anchor: place(solid.anchor) };
}

function build(room: Room, placed: PlacedRoom, state: RoomState): Built {
  const { top, right } = state.plot;
  const key = `${placed.at} ${placed.turn.toFixed(4)} ${room.id === "L" ? `${top} ${right}` : ""}`;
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
    furniture: room.furniture.map((solid) => stand(solid, place)),
  };
  built.set(room.id, { key, parts });
  return parts;
}

/* Faces: everything upright, drawn from far to near */

interface Face {
  far: number;
  path: Shape;
  colour: Rgb;
  /** A second colour at the other end of a long wall. */
  end?: Rgb;
}

function paintFaces(g: CanvasRenderingContext2D, faces: Face[]) {
  faces.sort((a, b) => b.far - a.far);
  g.lineWidth = 0.8;
  g.lineJoin = "round";
  for (const { path, colour, end } of faces) {
    let fill: string | CanvasGradient = css(colour);
    if (end && Math.abs(colour[0] - end[0]) + Math.abs(colour[2] - end[2]) > 5) {
      fill = g.createLinearGradient(path[0][0], path[0][1], path[1][0], path[1][1]);
      fill.addColorStop(0, css(colour));
      fill.addColorStop(1, css(end));
    }
    g.fillStyle = fill;
    g.strokeStyle = fill;
    g.beginPath();
    trace(g, path);
    g.closePath();
    g.fill();
    g.stroke();
  }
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

/** 1 when a wall looks straight at the lamp, 0 when it looks away. */
function facing(at: Point, out: Point, lamp: Point): number {
  const x = lamp[0] - at[0];
  const y = lamp[1] - at[1];
  return Math.max(0, (out[0] * x + out[1] * y) / (Math.hypot(x, y) || 1));
}

/** Adds the outline of a shadow: the shape, its far end, and the strip between them. */
function castShadow(g: CanvasRenderingContext2D, lens: Lens, shape: Shape, height: number, lamp: Point, lampHeight: number) {
  const k = height / (lampHeight - height);
  const tip = shape.map(([x, y]): Point => [x + (x - lamp[0]) * k, y + (y - lamp[1]) * k]);
  shape.forEach((point, i) => {
    const next = (i + 1) % shape.length;
    trace(g, clockwise([point, shape[next], tip[next], tip[i]]).map((p) => lens.toScreen(p)));
  });
  return tip;
}

/* The scene */

export function drawScene(g: CanvasRenderingContext2D, scene: Scene) {
  const { ratio, width, height } = scene;
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.globalAlpha = 1;
  g.globalCompositeOperation = "source-over";
  g.fillStyle = lampFill(g, scene, scene.ground);
  g.fillRect(0, 0, width, height);

  const rooms = scene.rooms.filter((room) => room.up > 0.01);
  if (rooms.length) drawRooms(g, scene, rooms);
  if (scene.blocks.length) drawBlocks(g, scene);
}

/** A sinking room takes on the colour of the ground. */
const solidity = (room: PlacedRoom) => smooth(room.up * 1.6);

function drawRooms(g: CanvasRenderingContext2D, scene: Scene, rooms: PlacedRoom[]) {
  const { lens, state, time, night, lampHeight } = scene;
  const lamp = lens.toWorld(scene.lamp);
  const parts = rooms.map((placed) => {
    const room = ROOMS[placed.id];
    const place = placer(placed);
    const shell = build(room, placed, state);
    const moving = room.moving?.(state, time).map((solid) => stand(solid, place)) ?? [];
    return {
      placed,
      room,
      place,
      shell,
      furniture: [...shell.furniture, ...moving],
      wall: room.wall * placed.up * (1 + placed.lift * 0.4),
    };
  });

  for (const { placed, room, shell } of parts) {
    g.save();
    g.beginPath();
    trace(g, shell.outline.map((point) => lens.toScreen(point)));
    g.clip();
    paintGround(g, scene, placed, room);
    if (placed.id === "C") paintFilm(g, scene, placed);
    paintCorners(g, scene, shell.inside);
    g.restore();
  }

  g.globalCompositeOperation = "multiply";
  g.fillStyle = css(under([255, 255, 255], mix(DAY_SHADOW, NIGHT_SHADOW, night)));
  g.beginPath();
  for (const { placed, shell, furniture, wall } of parts) {
    castShadow(g, lens, shell.outline, wall, lamp, lampHeight);
    for (const { solid, shape } of furniture) {
      if (solid.base) continue;
      const tip = castShadow(g, lens, shape, solid.height * placed.up, lamp, lampHeight);
      trace(g, clockwise(tip).map((point) => lens.toScreen(point)));
    }
  }
  g.fill();
  g.globalCompositeOperation = "source-over";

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
        faces.push({
          far: distance(edge.middle, [lens.x, lens.y]),
          path,
          colour: at(edge.a, path[0]),
          end: at(edge.b, path[1]),
        });
      }
    };
    wallFaces(shell.outer, scene.ground, 0);
    wallFaces(shell.inner, room.floor, own * 0.85);

    for (const { solid, shape, edges, middle, anchor } of furniture) {
      const height = solid.height * placed.up;
      const far = distance(anchor, [lens.x, lens.y]) - solid.order * 0.01;
      const screen = lens.toScreen(middle, height);
      const shadowed = !solid.glows && inShadow(middle, height, shell.outline, wall, lamp, lampHeight);
      const dark = shadowed ? mix([1, 1, 1], mix(DAY_SHADOW, NIGHT_SHADOW, night), 0.85 * (1 - own * 0.6)) : ([1, 1, 1] as const);
      const paint = (colour: Rgb): Rgb =>
        solid.glows
          ? mix(scene.ground, colour, strength)
          : tone(under(mix(colour, NIGHT, night * 0.3 * (1 - own)), dark), screen, own * 0.9);

      for (const edge of edges) {
        if (!visible(edge, lens)) continue;
        faces.push({
          far,
          path: upright(lens, edge, solid.base * placed.up, height),
          colour: paint(mix(solid.side, solid.top, 0.55 * facing(edge.middle, edge.out, lamp))),
        });
      }
      faces.push({ far: far - 0.001, path: shape.map((point) => lens.toScreen(point, height)), colour: paint(solid.top) });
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

  for (const { placed, place, room, shell, wall } of parts) {
    if (placed.id === "U") paintBall(g, scene, placed, place(trackAt(state.story)));
    const dusk = smooth((night - 0.35) * 1.6);
    if (room.glows) {
      g.save();
      g.beginPath();
      trace(g, shell.outline.map((point) => lens.toScreen(point, wall)));
      g.clip();
      g.globalCompositeOperation = "screen";
      for (const glow of room.glows(state, time)) {
        const on = Math.max(placed.lit, glow.off ? 0 : lerp(glow.day ?? 0, 1, dusk));
        if (on < 0.02) continue;
        const [x, y] = lens.toScreen(place(glow.at), glow.z);
        const radius = glow.radius * lens.scale(glow.z);
        const fill = g.createRadialGradient(x, y, 0, x, y, radius);
        const strength = glow.strength * on * solidity(placed);
        fill.addColorStop(0, css(glow.colour, strength));
        fill.addColorStop(0.45, css(glow.colour, strength * 0.38));
        fill.addColorStop(1, css(glow.colour, 0));
        g.fillStyle = fill;
        g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      }
      g.restore();
    }
  }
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
  g.fillStyle = css(under([255, 255, 255], mix(DAY_SHADOW, NIGHT_SHADOW, night)));
  g.beginPath();
  for (const { block, feet } of standing) {
    for (const shape of feet) {
      const tip = castShadow(g, lens, shape, block.height, lamp, blockLampHeight);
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
        faces.push({
          far: distance(edge.middle, [lens.x, lens.y]),
          path,
          colour: at(edge.a, path[0]),
          end: at(edge.b, path[1]),
        });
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
