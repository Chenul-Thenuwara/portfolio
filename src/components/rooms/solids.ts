import type { Rgb } from "./colour";
import { centre, distance, normal, type Point, type Shape } from "./geometry";
import type { Solid } from "./letters";

/**
 * Walls, furniture and everything else that stands. The graphics card gets all of it once and keeps it. For a new
 * picture it only has to know where the camera and the lamp are, what colour each thing has, and what comes first.
 */

/** One corner: its place, the other end of its side, where the surface looks, and which corner of which thing it is. */
export const CORNER_SIZE = 10;
/** Numbers for each thing: the colour in the light, the colour away from it, and its heights, its place and its own light. */
export const RECORD_SIZE = 12;
/** So many things are next to each other on the sheet for the graphics card. */
export const RECORDS_IN_ROW = 64;
/** Three numbers for each triangle: two inside a side of a wall, and eight for its soft edges. */
const SIDE_LENGTH = 30;
/** What belongs to a side when it is put in order: both of its places, and where it looks. */
const EDGE_SIZE = 6;

export interface Edge {
  a: Point;
  b: Point;
  out: Point;
  /** Where the surface looks at both ends. On a curve it turns bit by bit. */
  outA: Point;
  outB: Point;
  middle: Point;
}

/** Two sides that meet at a flatter angle than this belong to one curve. The numbers are cosines. */
export const CURVE = { room: 0.6, letter: 0.94 } as const;

export function edgesOf(shape: Shape, { longest = Infinity, inwards = false, curve = CURVE.room as number } = {}): Edge[] {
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
    const [x, y] = [a[0] + b[0], a[1] + b[1]];
    const long = Math.sqrt(x * x + y * y) || 1;
    return [x / long, y / long];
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

export const along = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

type Range = readonly [from: number, to: number];

/** One thing that stands, on the plan of its room. */
export interface Thing {
  solid: Solid;
  middle: Point;
  /** How far the shape goes from there. */
  reach: number;
  anchor: Point;
  /** Its sides, and the triangles of its top. */
  edges: Range;
  top: Range;
}

/** Things that belong together and always stand the same way to each other. */
export class Model {
  readonly things: Thing[] = [];
  /** Places in the list of triangles. */
  shadows: Range = [0, 0];
  wallShadows: Range = [0, 0];
  outer: Range = [0, 0];
  inner: Range = [0, 0];
  /** How many records it needs. The walls come after the things, first the outer sides, then the inner ones. */
  records = 0;
  edges: Float32Array = new Float32Array();
  corners: Float32Array = new Float32Array();
  order: Uint32Array = new Uint32Array();
  /** Where it is in the stock. */
  firstRecord = 0;
  firstCorner = 0;
  firstIndex = 0;

  private readonly list: number[] = [];
  private readonly triangles: number[] = [];
  private readonly sides: number[] = [];

  /** Each group of things has its own place. With `few`, everything has fewer corners. */
  constructor(groups: readonly { solids: readonly Solid[]; place: (point: Point) => Point }[], few: boolean, walls?: { outer: Edge[]; inner: Edge[] }) {
    const spots = groups.flatMap(({ solids, place }) => solids.map(() => place));
    for (const { solids, place } of groups) for (const solid of solids) this.add(solid, place, few);
    this.records = this.things.length;
    if (walls) {
      this.outer = this.wall(walls.outer, 1);
      this.inner = this.wall(walls.inner, -1);
      this.wallShadows = [this.outer[0] * SIDE_LENGTH, this.outer[1] * SIDE_LENGTH];
    }
    // All sides come first, so the place of a side in the list says where its triangles are.
    this.things.forEach((thing, i) => {
      const shape = (few ? thing.solid.rough : thing.solid.shape).map(spots[i]);
      this.things[i] = { ...thing, top: this.lid(shape, i) };
    });
    const from = this.triangles.length;
    this.things.forEach(({ solid }, i) => {
      if (solid.base) return;
      const { dark } = solid;
      const shape = (few && dark.length > 20 ? dark.filter((_, corner) => corner % 2 === 0) : dark).map(spots[i]);
      shape.forEach((a, corner) => this.side(a, shape[(corner + 1) % shape.length], [0, 0], [0, 0], 1, i));
    });
    this.shadows = [from, this.triangles.length];
    this.corners = Float32Array.from(this.list);
    this.order = Uint32Array.from(this.triangles);
    this.edges = Float32Array.from(this.sides);
    this.list.length = this.triangles.length = this.sides.length = 0;
  }

  private add(solid: Solid, place: (point: Point) => Point, few: boolean) {
    const shape = (few ? solid.rough : solid.shape).map(place);
    const middle = centre(shape);
    const reach = Math.max(...shape.map((point) => distance(point, middle)));
    const edges = this.upright(edgesOf(shape), 1, this.things.length);
    this.things.push({ solid, middle, reach, anchor: place(solid.anchor), edges, top: [0, 0] });
  }

  private wall(edges: Edge[], sign: 1 | -1): Range {
    return this.upright(edges, sign, this.records++);
  }

  private upright(edges: Edge[], sign: 1 | -1, record: number): Range {
    const from = this.sides.length / EDGE_SIZE;
    for (const { a, b, out, outA, outB, middle } of edges) {
      this.sides.push(...a, ...out, ...middle);
      this.side(a, b, outA, outB, sign, record);
    }
    return [from, this.sides.length / EDGE_SIZE];
  }

  /** Four corners, each of them once inside of the soft edge and once outside. */
  private side(a: Point, b: Point, outA: Point, outB: Point, sign: number, record: number) {
    const first = this.list.length / CORNER_SIZE;
    for (let corner = 0; corner < 4; corner++) {
      const isEnd = corner === 1 || corner === 2;
      for (const ring of [0, 1]) this.list.push(...(isEnd ? b : a), ...(isEnd ? a : b), ...(isEnd ? outB : outA), corner, ring, sign, record);
    }
    this.fill(first, 4);
  }

  /** The top. Every corner knows the way out of the shape. */
  private lid(shape: Shape, record: number): Range {
    const from = this.triangles.length;
    const first = this.list.length / CORNER_SIZE;
    const n = shape.length;
    shape.forEach((point, i) => {
      const [ax, ay] = normal(shape[(i + n - 1) % n], point);
      const [bx, by] = normal(point, shape[(i + 1) % n]);
      const k = 1 / Math.max(0.5, 1 + ax * bx + ay * by);
      for (const ring of [0, 1]) this.list.push(...point, (ax + bx) * k, (ay + by) * k, 0, 0, 4, ring, 1, record);
    });
    this.fill(first, n);
    return [from, this.triangles.length];
  }

  private fill(first: number, n: number) {
    for (let i = 2; i < n; i++) this.triangles.push(first, first + (i - 1) * 2, first + i * 2);
    for (let i = 0; i < n; i++) {
      const [a, b] = [first + i * 2, first + ((i + 1) % n) * 2];
      this.triangles.push(a, b, b + 1, a, b + 1, a + 1);
    }
  }
}

/** All models, one after the other, the way the graphics card has them. */
export class Stock {
  corners = new Float32Array(0);
  order = new Uint32Array(0);
  records = new Float32Array(0);
  /** Goes up when a model is new. What comes before `changed` is still the same then. */
  version = 0;
  changed = { corner: 0, index: 0 };
  length = { corners: 0, order: 0, records: 0 };
  private readonly models = new Map<string, { key: unknown; model: Model }>();

  /** The model with this name. It is made again when its key is another one. New ones come last, so put those that change last. */
  get(name: string, key: unknown, make: () => Model): Model {
    const known = this.models.get(name);
    if (known && known.key === key) return known.model;
    const model = make();
    this.models.set(name, { key, model });
    this.putTogether(name);
    return model;
  }

  has(name: string) {
    return this.models.has(name);
  }

  private putTogether(name: string) {
    const all = [...this.models];
    const start = all.findIndex(([other]) => other === name);
    let [corners, order, records] = [0, 0, 0];
    if (start > 0) {
      const { model } = all[start - 1][1];
      corners = model.firstCorner + model.corners.length / CORNER_SIZE;
      order = model.firstIndex + model.order.length;
      records = model.firstRecord + model.records;
    }
    this.changed = this.sent === this.version ? { corner: corners, index: order } : { corner: Math.min(this.changed.corner, corners), index: Math.min(this.changed.index, order) };
    this.version++;
    const rest = all.slice(start).map(([, { model }]) => model);
    const sum = (count: (model: Model) => number) => rest.reduce((total, model) => total + count(model), 0);
    this.corners = grown(this.corners, corners * CORNER_SIZE + sum((model) => model.corners.length));
    this.order = grown(this.order, order + sum((model) => model.order.length));
    this.records = grown(this.records, Math.ceil((records + sum((model) => model.records)) / RECORDS_IN_ROW) * RECORDS_IN_ROW * RECORD_SIZE);
    for (const model of rest) {
      model.firstCorner = corners;
      model.firstIndex = order;
      model.firstRecord = records;
      this.corners.set(model.corners, corners * CORNER_SIZE);
      for (let at = corners * CORNER_SIZE + 9, end = at + model.corners.length; at < end; at += CORNER_SIZE) this.corners[at] += records;
      for (let i = 0; i < model.order.length; i++) this.order[order + i] = model.order[i] + corners;
      corners += model.corners.length / CORNER_SIZE;
      order += model.order.length;
      records += model.records;
    }
    this.length = { corners, order, records };
  }

  /** The version that the graphics card has. */
  sent = -1;

  record(id: number, bright: Rgb, dark: Rgb, low: number, high: number, place: number, own: number) {
    const { records } = this;
    const at = id * RECORD_SIZE;
    records[at] = bright[0] / 255;
    records[at + 1] = bright[1] / 255;
    records[at + 2] = bright[2] / 255;
    records[at + 4] = dark[0] / 255;
    records[at + 5] = dark[1] / 255;
    records[at + 6] = dark[2] / 255;
    records[at + 8] = low;
    records[at + 9] = high;
    records[at + 10] = place;
    records[at + 11] = own;
  }
}

function grown<T extends Float32Array | Float64Array | Uint32Array>(list: T, length: number): T {
  if (list.length >= length) return list;
  const larger = new (list.constructor as new (length: number) => T)(Math.ceil(length * 1.25));
  larger.set(list);
  return larger;
}

/** What is painted in one picture, the far things first. */
export class Queue {
  order = new Uint32Array(1 << 16);
  length = 0;
  private keys = new Float64Array(1 << 11);
  private models: Model[] = [];
  /** A side of a wall, or below zero a whole thing. */
  private what: number[] = [];
  private eyes: Point[] = [];

  constructor(private readonly stock: Stock) {}

  clear() {
    this.length = 0;
  }

  /** Every place in the list of the stock is below this. */
  private static readonly MOST = 1 << 14;

  private next(far: number, model: Model, what: number, eye: Point) {
    const n = this.models.length;
    if (n === this.keys.length) this.keys = grown(this.keys, n * 2);
    // The order they were added in decides when two are equally far away.
    this.keys[n] = Math.round((far + 10) * 1e5) * Queue.MOST + (Queue.MOST - 1 - n);
    this.models.push(model);
    this.what.push(what);
    this.eyes.push(eye);
  }

  /** The sides of a wall that face the eye. */
  walls(model: Model, [from, to]: Range, eye: Point) {
    const { edges } = model;
    for (let i = from; i < to; i++) {
      if (!faces(edges, i, eye)) continue;
      const x = edges[i * EDGE_SIZE + 4] - eye[0];
      const y = edges[i * EDGE_SIZE + 5] - eye[1];
      this.next(Math.sqrt(x * x + y * y), model, i, eye);
    }
  }

  thing(model: Model, i: number, eye: Point) {
    const { anchor, solid } = model.things[i];
    this.next(distance(anchor, eye) - solid.order * 0.01, model, -1 - i, eye);
  }

  /** Puts everything since the last time in order. */
  finish(): Range {
    const from = this.length;
    const count = this.models.length;
    const keys = this.keys.subarray(0, count).sort();
    for (let k = count - 1; k >= 0; k--) {
      const n = Queue.MOST - 1 - (keys[k] % Queue.MOST);
      const [model, what] = [this.models[n], this.what[n]];
      if (what >= 0) {
        this.copy(model.firstIndex + what * SIDE_LENGTH, SIDE_LENGTH);
        continue;
      }
      const { edges, top } = model.things[-1 - what];
      for (let i = edges[0]; i < edges[1]; i++) {
        if (faces(model.edges, i, this.eyes[n])) this.copy(model.firstIndex + i * SIDE_LENGTH, SIDE_LENGTH);
      }
      this.copy(model.firstIndex + top[0], top[1] - top[0]);
    }
    this.models.length = this.what.length = this.eyes.length = 0;
    return [from, this.length];
  }

  private copy(from: number, count: number) {
    if (this.length + count > this.order.length) this.order = grown(this.order, (this.length + count) * 2);
    const { order } = this;
    const source = this.stock.order;
    let to = this.length;
    for (let i = from; i < from + count; i++) order[to++] = source[i];
    this.length = to;
  }
}

/** Only sides that face the point below the camera can be seen. */
function faces(edges: Float32Array, i: number, eye: Point) {
  const at = i * EDGE_SIZE;
  return edges[at + 2] * (eye[0] - edges[at]) + edges[at + 3] * (eye[1] - edges[at + 1]) > 0;
}
