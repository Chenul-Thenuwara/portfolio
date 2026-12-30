import type { Rgb } from "./colour";
import type { Lens } from "./engine";
import type { Point, Shape } from "./geometry";
import { CORNER_SIZE, RECORD_SIZE, RECORDS_IN_ROW, type Model, type Queue, type Stock } from "./solids";

/**
 * Draws with the graphics card. The whole picture is a list of triangles in page pixels,
 * drawn in the order they were added. Every edge fades out over one pixel of the screen.
 */

/** One corner: its place, its place on a picture or in a glow, its colour, and how the lamp shines on it. */
const SIZE = 6;
const BYTES = SIZE * 4;

export interface Ink {
  /** From 0 to 1. */
  alpha?: number;
  /** The lamp shines on it. From 0 to 1 is how much of the light belongs to the room itself. */
  own?: number;
  /** Makes the shape larger by this much on all sides. */
  grow?: number;
  /** Half of how wide its edges are. */
  soft?: number;
  /** The triangles of a shape with dents. */
  parts?: readonly number[];
  /** The same corners on a picture. */
  on?: Shape;
}

const PLAIN: Ink = {};
/** Sides and tops get a little larger than they are, or the ground would shine through where two of them meet. */
export const SNUG = 0.4;

/** A piece of a mesh that is drawn at once. */
export type Part = readonly [mesh: Mesh, from: number, to: number];

const byte = (value: number) => (value <= 0 ? 0 : value >= 255 ? 255 : (value + 0.5) | 0);
const pack = (colour: Rgb, alpha: number) => byte(colour[0]) | (byte(colour[1]) << 8) | (byte(colour[2]) << 16) | (byte(alpha * 255) << 24);
const packLight = (own = -1) => (own < 0 ? 0 : 255 | (byte(own * 255) << 8));

/**
 * A list of triangles. It is filled again for almost every picture, thousands of corners at a time,
 * so it writes straight into the memory that goes to the graphics card.
 */
export class Mesh {
  /** Half a pixel of the screen. Edges fade out from this much inside a shape to this much outside. */
  static soft = 0.5;
  /** The same for shadows, which have softer edges. */
  static blur = 0.5;
  /** The part of the page that shows. What is outside of it is left out. */
  static view: Box = [-Infinity, -Infinity, Infinity, Infinity];

  floats = new Float32Array(SIZE * 4096);
  private words = new Uint32Array(this.floats.buffer);
  order = new Uint32Array(1 << 14);
  corners = 0;
  length = 0;
  /** Goes up with every change, so the graphics card gets the new one. */
  version = 0;

  private things: { far: number; from: number; to: number }[] = [];
  private old = new Uint32Array(1 << 14);
  /** The corners of the shape that is being drawn. */
  private xs = new Float64Array(256);
  private ys = new Float64Array(256);
  private n = 0;

  clear() {
    this.corners = 0;
    this.length = 0;
    this.version++;
  }

  /** Everything that `add` adds, as one part. */
  part(add: () => void): Part {
    const from = this.length;
    add();
    return [this, from, this.length];
  }

  /** Puts the things that `add` adds in order, the far ones first. Every thing starts with `next`. */
  sort(add: () => void) {
    const start = this.length;
    const things: typeof this.things = (this.things = []);
    add();
    things.forEach((thing, i) => {
      thing.to = things[i + 1]?.from ?? this.length;
    });
    if (this.old.length < this.length) this.old = new Uint32Array(this.order.length);
    const { order, old } = this;
    old.set(order.subarray(start, this.length), start);
    let at = start;
    for (const { from, to } of things.sort((a, b) => b.far - a.far)) {
      for (let i = from; i < to; i++) order[at++] = old[i];
    }
  }

  next(far: number) {
    this.things.push({ far, from: this.length, to: 0 });
  }

  private makeRoom(corners: number, length: number) {
    if ((this.corners + corners) * SIZE > this.floats.length) {
      const larger = new Float32Array(Math.max(this.floats.length * 2, (this.corners + corners) * SIZE));
      larger.set(this.floats);
      this.floats = larger;
      this.words = new Uint32Array(larger.buffer);
    }
    if (this.length + length > this.order.length) {
      const larger = new Uint32Array(Math.max(this.order.length * 2, this.length + length));
      larger.set(this.order);
      this.order = larger;
    }
  }

  private corner(x: number, y: number, ink: number, light: number, u = 0, v = 0) {
    const at = this.corners * SIZE;
    const { floats, words } = this;
    floats[at] = x;
    floats[at + 1] = y;
    floats[at + 2] = u;
    floats[at + 3] = v;
    words[at + 4] = ink;
    words[at + 5] = light;
    return this.corners++;
  }

  private triangle(a: number, b: number, c: number) {
    const { order } = this;
    order[this.length] = a;
    order[this.length + 1] = b;
    order[this.length + 2] = c;
    this.length += 3;
  }

  private inside(first: number, step: number, count: number, parts?: readonly number[]) {
    if (parts) for (let i = 0; i < parts.length; i += 3) this.triangle(first + parts[i] * step, first + parts[i + 1] * step, first + parts[i + 2] * step);
    else for (let i = 2; i < count; i++) this.triangle(first, first + (i - 1) * step, first + i * step);
  }

  /** Two rings of corners that belong together, as the strip between them. */
  private strip(first: number, second: number, count: number, step: number) {
    for (let i = 0; i < count; i++) {
      const next = i + 1 === count ? 0 : i + 1;
      this.triangle(first + i * step, first + next * step, second + next * step);
      this.triangle(first + i * step, second + next * step, second + i * step);
    }
  }

  /** The next corner of a shape. `fill` closes it. */
  to(x: number, y: number) {
    this.xs[this.n] = x;
    this.ys[this.n++] = y;
  }

  /** The next corner of a shape, seen from above. */
  see(lens: Lens, point: Point, z = 0) {
    const scale = lens.focal / (lens.height - z);
    this.xs[this.n] = lens.cx + (point[0] - lens.x) * scale;
    this.ys[this.n++] = lens.cy + (point[1] - lens.y) * scale;
  }

  /** Fills the shape in one colour, or with a colour for each of its corners. */
  fill(colour: Rgb | readonly Rgb[], { alpha = 1, own, grow = 0, soft = Mesh.soft, parts, on }: Ink = PLAIN) {
    const { xs, ys, n } = this;
    this.n = 0;

    let area = 0;
    let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0, before = n - 1; i < n; before = i++) {
      const x = xs[i];
      const y = ys[i];
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
      area += xs[before] * y - x * ys[before];
    }
    const { view } = Mesh;
    const edge = grow + soft;
    if (right + edge < view[0] || left - edge > view[2] || bottom + edge < view[1] || top - edge > view[3]) return;

    this.makeRoom(n * 2, n * 9);
    // Most of a picture goes through here, so this writes to the memory without any detours.
    const { floats, words, order } = this;
    const first = this.corners;
    const light = packLight(own);
    const single = typeof colour[0] === "number";
    let ink = single ? pack(colour as Rgb, alpha) : 0;
    const side = area < 0 ? -1 : 1;
    const inner = (grow - soft) * side;
    const outer = edge * side;

    let to = first * SIZE;
    let x = xs[0];
    let y = ys[0];
    let dx = x - xs[n - 1];
    let dy = y - ys[n - 1];
    let length = Math.sqrt(dx * dx + dy * dy) || 1;
    // The direction out of the shape, for the side before a corner and the side after it.
    let bx = dy / length;
    let by = -dx / length;
    for (let i = 0; i < n; i++) {
      const next = i + 1 === n ? 0 : i + 1;
      dx = xs[next] - x;
      dy = ys[next] - y;
      length = Math.sqrt(dx * dx + dy * dy) || 1;
      const ax = dy / length;
      const ay = -dx / length;
      const k = 1 / Math.max(0.5, 1 + bx * ax + by * ay);
      const ox = (bx + ax) * k;
      const oy = (by + ay) * k;
      if (!single) ink = pack(colour[i] as Rgb, alpha);
      const u = on ? on[i][0] : 0;
      const v = on ? on[i][1] : 0;
      floats[to] = x + ox * inner;
      floats[to + 1] = y + oy * inner;
      floats[to + 2] = u;
      floats[to + 3] = v;
      words[to + 4] = ink;
      words[to + 5] = light;
      floats[to + 6] = x + ox * outer;
      floats[to + 7] = y + oy * outer;
      floats[to + 8] = u;
      floats[to + 9] = v;
      words[to + 10] = ink & 0xffffff;
      words[to + 11] = light;
      to += 2 * SIZE;
      x = xs[next];
      y = ys[next];
      bx = ax;
      by = ay;
    }
    this.corners += n * 2;

    this.inside(first, 2, n, parts);
    let at = this.length;
    for (let i = 0; i < n; i++) {
      const a = first + i * 2;
      const b = i + 1 === n ? first : a + 2;
      order[at] = a;
      order[at + 1] = b;
      order[at + 2] = b + 1;
      order[at + 3] = a;
      order[at + 4] = b + 1;
      order[at + 5] = a + 1;
      at += 6;
    }
    this.length = at;
  }

  /** A whole shape at once. */
  shape(shape: Shape, colour: Rgb | readonly Rgb[], ink?: Ink) {
    for (const point of shape) this.to(point[0], point[1]);
    this.fill(colour, ink);
  }

  /** The band between two outlines with the same corners, like the top of a wall. */
  band(outer: Shape, inner: Shape, colour: Rgb, { alpha = 1, own }: Ink = PLAIN) {
    const n = outer.length;
    this.makeRoom(n * 4, n * 18);
    const first = this.corners;
    const [full, none, light] = [pack(colour, alpha), pack(colour, 0), packLight(own)];
    for (let i = 0; i < n; i++) {
      const [ox, oy] = outer[i];
      const [ix, iy] = inner[i];
      const k = Mesh.soft / (Math.hypot(ox - ix, oy - iy) || 1);
      const [dx, dy] = [(ox - ix) * k, (oy - iy) * k];
      this.corner(ox + dx, oy + dy, none, light);
      this.corner(ox - dx, oy - dy, full, light);
      this.corner(ix + dx, iy + dy, full, light);
      this.corner(ix - dx, iy - dy, none, light);
    }
    for (let ring = 0; ring < 3; ring++) this.strip(first + ring, first + ring + 1, n, 4);
  }

  /** From one ring to another one with the same number of corners, and from one colour to the other. */
  blend(from: Shape, to: Shape, a: Rgb, b: Rgb, alphas: readonly [number, number] = [1, 1]) {
    this.makeRoom(from.length * 2, from.length * 6);
    const first = this.corners;
    from.forEach(([x, y], i) => {
      this.corner(x, y, pack(a, alphas[0]), 0);
      this.corner(to[i][0], to[i][1], pack(b, alphas[1]), 0);
    });
    this.strip(first, first + 1, from.length, 2);
  }

  /** The part of a pool of light that falls into a shape. */
  glow(shape: Shape, [x, y]: Point, radius: number, colour: Rgb, strength: number, parts?: readonly number[]) {
    const { view } = Mesh;
    if (x + radius < view[0] || x - radius > view[2] || y + radius < view[1] || y - radius > view[3]) return;
    this.makeRoom(shape.length, shape.length * 3);
    const first = this.corners;
    const ink = pack(colour, strength);
    for (const [px, py] of shape) this.corner(px, py, ink, 0, (px - x) / radius, (py - y) / radius);
    this.inside(first, 1, shape.length, parts);
  }

  /** A rectangle of the page, with the part of a picture that goes on it. */
  sheet([left, top, right, bottom]: Box, colour: Rgb, { alpha = 1, own }: Ink = PLAIN, [l, t, r, b]: Box = [0, 0, 0, 0]) {
    this.makeRoom(4, 6);
    const [ink, light] = [pack(colour, alpha), packLight(own)];
    const first = this.corner(left, top, ink, light, l, t);
    this.corner(right, top, ink, light, r, t);
    this.corner(right, bottom, ink, light, r, b);
    this.corner(left, bottom, ink, light, l, b);
    this.inside(first, 1, 4);
  }

  /** The rectangle around all corners from `first` on. */
  around(first: number): Box {
    const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let at = first * SIZE; at < this.corners * SIZE; at += SIZE) {
      const [x, y] = [this.floats[at], this.floats[at + 1]];
      box[0] = Math.min(box[0], x);
      box[1] = Math.min(box[1], y);
      box[2] = Math.max(box[2], x);
      box[3] = Math.max(box[3], y);
    }
    return box;
  }
}

export type Box = readonly [left: number, top: number, right: number, bottom: number];

/** What is the same for everything in one picture. */
export interface Light {
  width: number;
  height: number;
  /** How much of the canvas is above the screen. */
  above: number;
  lamp: Point;
  /** How far the light of the lamp goes. */
  reach: number;
  /** The light under the lamp, at a third of its reach, and at the end of it. */
  falloff: readonly Rgb[];
  /** What a shadow leaves of the light. */
  shadow: Rgb;
}

/** A picture of a floor, and the part of the room that is on it. */
export interface FloorPicture {
  texture: WebGLTexture;
  box: Box;
}

interface FloorInk {
  picture: FloorPicture;
  strength: number;
  /** The light of the film in the cinema. */
  film: Rgb;
  filmStrength: number;
}

/** The shadows of the things in one model. Those of rooms are part of the walls, those of people lie on the floors too. */
export interface Shadows {
  model: Model;
  range: readonly [from: number, to: number];
  isPeople: boolean;
}

/** Everything that stands, and how the camera sees it. */
export interface Solids {
  stock: Stock;
  queue: Queue;
  /** Where each room is, and the cosine and the sine of its turn. */
  places: Float32Array;
  shadows: Shadows[];
  camera: Lens;
  /** The lamp above the plan. */
  lamp: Point;
  lampHeight: number;
}

const HEAD = `#version 300 es
precision highp float;
layout(std140) uniform Scene {
  vec4 view;
  vec4 lamp;
  vec4 near;
  vec4 middle;
  vec4 far;
  vec4 shade;
};
`;

const CORNERS = `${HEAD}
layout(location = 0) in vec2 at;
layout(location = 1) in vec2 on;
layout(location = 2) in vec4 ink;
layout(location = 3) in vec2 light;
out vec2 place;
out vec2 spot;
out vec4 tint;
out vec2 lit;
void main() {
  place = at;
  spot = on;
  tint = ink;
  lit = light;
  gl_Position = vec4(at.x / view.x * 2. - 1., 1. - (at.y + view.z) / view.y * 2., 0., 1.);
}`;

/** What stands is stored on its plan. This is where the camera looks at it, and where the lamp shines on it. */
const UPRIGHT = `${HEAD}
layout(location = 0) in vec2 here;
layout(location = 1) in vec2 there;
layout(location = 2) in vec2 facing;
layout(location = 3) in vec4 part;
uniform highp sampler2D things;
uniform vec4 places[7];
/** The point below the camera, and where it is on the screen. */
uniform vec4 camera;
/** How far away things look, the height of the camera, half of a soft edge, and how much larger everything gets. */
uniform vec4 zoom;
/** The lamp above the plan, and its height. */
uniform vec4 beam;
/** The colour of a shadow. Without one, this is the thing itself. */
uniform vec4 fall;
out vec2 place;
out vec2 spot;
out vec4 tint;
out vec2 lit;

vec2 seen(vec2 at, float z) {
  return camera.zw + (at - camera.xy) * (zoom.x / (zoom.y - z));
}

vec2 thrown(vec2 at, float z) {
  return at + (at - beam.xy) * (z / (beam.z - z));
}

/** On the lit side of a wall its shadow starts a little away from it, or the soft edge would show in front of the wall. */
vec2 start(vec2 foot, vec2 tip, vec2 outwards) {
  vec2 way = tip - foot;
  float side = dot(normalize(beam.xy - foot), outwards);
  float hair = 2. * zoom.z * zoom.y / zoom.x;
  return side > 0. ? foot + way * min(1., hair / max(.2, side) / max(length(way), 1e-5)) : foot;
}

float looks(vec2 at, vec2 way) {
  vec2 d = beam.xy - at;
  return max(0., dot(way, d) / max(length(d), 1e-5));
}

vec2 outwards(vec2 from, vec2 to) {
  vec2 d = to - from;
  return vec2(d.y, -d.x) / max(length(d), 1e-6);
}

/** The light of the lamp at a place on the screen. */
vec3 light(vec2 at) {
  float d = min(distance(at, lamp.xy) / lamp.z, 1.);
  return d < .36 ? mix(near.rgb, middle.rgb, d / .36) : mix(middle.rgb, far.rgb, (d - .36) / .64);
}

void main() {
  int id = int(part.w);
  ivec2 cell = ivec2((id % ${RECORDS_IN_ROW}) * 3, id / ${RECORDS_IN_ROW});
  vec4 bright = texelFetch(things, cell, 0);
  vec4 dark = texelFetch(things, cell + ivec2(1, 0), 0);
  /** Its lowest and its highest point, its room, and for walls how much of the light is their own. */
  vec4 thing = texelFetch(things, cell + ivec2(2, 0), 0);
  vec4 room = places[int(thing.z)];
  mat2 turn = mat2(room.z, room.w, -room.w, room.z);
  vec2 at = room.xy + turn * here;
  bool isShadow = fall.a > 0.;
  float grow = zoom.w + (part.y > .5 ? zoom.z : -zoom.z);
  vec2 corner;
  vec3 colour = bright.rgb;

  if (part.x > 3.5) {
    corner = seen(at, thing.y) + turn * there * grow;
  } else {
    int i = int(part.x);
    bool isEnd = i == 1 || i == 2;
    vec2 other = room.xy + turn * there;
    vec2 a = isEnd ? other : at;
    vec2 b = isEnd ? at : other;
    vec2 four[4];
    if (isShadow) {
      vec2 ta = thrown(a, thing.y);
      vec2 tb = thrown(b, thing.y);
      vec2 side = outwards(a, b);
      bool isWall = thing.w >= 0.;
      four[0] = seen(isWall ? start(a, ta, side) : a, 0.);
      four[1] = seen(isWall ? start(b, tb, side) : b, 0.);
      four[2] = seen(tb, 0.);
      four[3] = seen(ta, 0.);
    } else {
      four[0] = seen(a, thing.x);
      four[1] = seen(b, thing.x);
      four[2] = seen(b, thing.y);
      four[3] = seen(a, thing.y);
    }
    vec2 before = outwards(four[(i + 3) % 4], four[i]);
    vec2 after = outwards(four[i], four[(i + 1) % 4]);
    vec2 p = four[2] - four[0];
    vec2 q = four[3] - four[1];
    float side = isShadow ? (p.x * q.y - p.y * q.x < 0. ? -1. : 1.) : part.z;
    corner = four[i] + (before + after) / max(.5, 1. + dot(before, after)) * side * grow;
    // Almost nothing of a low side shows. What does is one line around the top, without any corners of its own.
    if (!isShadow && thing.w < 0. && distance(four[0], four[3]) < 1.2) corner = four[i] + (i < 2 ? turn * facing * grow : vec2(0.));

    float faces = looks(at, turn * facing);
    if (thing.w < 0.) {
      colour = mix(dark.rgb, bright.rgb, .55 * faces);
    } else {
      float t = min(faces * 1.45, 1.);
      colour = mix(dark.rgb, bright.rgb, t * t * (3. - 2. * t)) * mix(light(seen(at, 0.)), vec3(1., .95, .86), thing.w);
    }
  }
  place = corner;
  spot = vec2(0.);
  lit = vec2(0.);
  tint = vec4(isShadow ? fall.rgb : colour, part.y > .5 ? 0. : 1.);
  gl_Position = vec4(corner.x / view.x * 2. - 1., 1. - (corner.y + view.z) / view.y * 2., 0., 1.);
}`;

const PIXELS = `${HEAD}
in vec2 place;
in vec2 spot;
in vec4 tint;
in vec2 lit;
uniform sampler2D shadows;
uniform sampler2D picture;
uniform vec4 frame;
uniform vec4 film;
uniform vec4 how;
out vec4 colour;

vec3 light() {
  float d = min(distance(place, lamp.xy) / lamp.z, 1.);
  vec3 falloff = d < .36 ? mix(near.rgb, middle.rgb, d / .36) : mix(middle.rgb, far.rgb, (d - .36) / .64);
  return mix(vec3(1.), mix(falloff, vec3(1., .95, .86), lit.y), lit.x);
}

/** Keeps soft light from showing steps. */
float grain() {
  return (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255. * lit.x;
}

vec4 shadow() {
  return texelFetch(shadows, ivec2(gl_FragCoord.xy), 0);
}
`;

const SHAPES = `${PIXELS}
void main() {
  colour = vec4(tint.rgb * light() + grain(), 1.) * tint.a;
}`;

/** The ground and the floors. The film in the cinema throws its light back over the seats. */
const GROUND = `${PIXELS}
void main() {
  vec4 paint = texture(picture, (spot - frame.xy) / frame.zw, -.6) * how.x;
  vec3 c = (tint.rgb * (1. - paint.a) + paint.rgb) * light();
  vec2 edge = max(fwidth(spot), 1e-5);
  float beam = clamp((1.1 - spot.x) / edge.x, 0., 1.) * clamp((1.5 + (1.1 - spot.x) * .459 - abs(spot.y)) / edge.y, 0., 1.);
  vec3 cinema = film.rgb * film.a * beam;
  c += cinema - c * cinema;
  vec4 dark = shadow();
  c *= mix(vec3(1.), shade.rgb, max(dark.r, dark.g * how.y));
  colour = vec4(c + grain(), 1.) * tint.a;
}`;

const GLOW = `${PIXELS}
void main() {
  float d = length(spot);
  float strength = d < how.x ? mix(1., how.y, d / how.x) : how.y * max(0., (1. - d) / (1. - how.x));
  colour = vec4(tint.rgb * tint.a * strength, 0.);
}`;

const LABEL = `${PIXELS}
void main() {
  colour = vec4(tint.rgb, 1.) * tint.a * texture(picture, (spot - frame.xy) / frame.zw).a;
}`;

/** The shadows of headings and pictures, on top of everything that is there already. */
const VEIL = `${PIXELS}
void main() {
  colour = vec4(mix(vec3(1.), shade.rgb, shadow().b), 1.);
}`;

const UNIFORMS = ["frame", "film", "how", "places", "camera", "zoom", "beam", "fall"] as const;

interface Program {
  program: WebGLProgram;
  at: Partial<Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>>;
}

export type Painter = ReturnType<typeof makePainter>;

/** Everything for painting on a canvas, or null when this browser can't do it. */
export function openPaintbox(canvas: HTMLCanvasElement) {
  const wishes: WebGLContextAttributes = { alpha: false, antialias: false, depth: false, stencil: false };
  const quick = canvas.getContext("webgl2", { ...wishes, failIfMajorPerformanceCaveat: true });
  const gl = quick ?? canvas.getContext("webgl2", wishes);
  if (!gl) return null;

  let painter: Painter | null = makePainter(gl);
  // Phones take the memory away from pages in the background. When it comes back, everything has to go there again.
  const lose = (event: Event) => {
    event.preventDefault();
    painter = null;
  };
  const restore = () => {
    painter = makePainter(gl);
  };
  canvas.addEventListener("webglcontextlost", lose);
  canvas.addEventListener("webglcontextrestored", restore);

  return {
    /** There is no graphics card, so the processor has to do all of it. */
    slow: !quick,
    /** Null until the graphics card is ready. */
    painter: () => (painter?.isReady() ? painter : null),
    /** The graphics card doesn't understand the programs. */
    isBroken: () => painter?.isBroken() ?? false,
    close() {
      canvas.removeEventListener("webglcontextlost", lose);
      canvas.removeEventListener("webglcontextrestored", restore);
    },
  };
}

function makePainter(gl: WebGL2RenderingContext) {
  const { canvas } = gl;
  const compiled = gl.getExtension("KHR_parallel_shader_compile");

  const sources = [[CORNERS, SHAPES], [CORNERS, GROUND], [CORNERS, GLOW], [CORNERS, LABEL], [CORNERS, VEIL], [UPRIGHT, SHAPES]];
  const programs = sources.map(([corners, pixels]): Program => {
    const program = gl.createProgram();
    for (const [kind, source] of [[gl.VERTEX_SHADER, corners], [gl.FRAGMENT_SHADER, pixels]] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    return { program, at: {} };
  });
  const [shapes, ground, glow, label, veil, upright] = programs;
  let state: "waiting" | "ready" | "broken" = "waiting";

  const light = gl.createBuffer();
  const numbers = new Float32Array(24);
  const meshes = new WeakMap<Mesh, { corners: WebGLVertexArrayObject; buffers: WebGLBuffer[]; version: number }>();

  /** What stands: its corners, everything in the order it was made, and what shows in the order it is painted. */
  const store = { corners: gl.createBuffer(), all: gl.createBuffer(), queue: gl.createBuffer(), byModel: gl.createVertexArray(), inOrder: gl.createVertexArray() };
  const records = gl.createTexture();
  let room = { corners: 0, order: 0, rows: 0 };
  let sentVersion = -1;

  const shadowMap = gl.createTexture();
  const shadowSheet = gl.createFramebuffer();

  const paper = document.createElement("canvas").getContext("2d")!;
  const pictures = new Map<string, FloorPicture & { key: string }>();
  let repainted = false;
  let behind = false;

  /** Asks how the programs are doing without making the page wait for them. */
  function isReady() {
    if (state !== "waiting") return state === "ready";
    const every = (question: number) => programs.every(({ program }) => gl.getProgramParameter(program, question));
    if (compiled && !every(compiled.COMPLETION_STATUS_KHR)) return false;
    if (!every(gl.LINK_STATUS)) {
      state = "broken";
      return false;
    }
    for (const { program, at } of programs) {
      gl.useProgram(program);
      gl.uniformBlockBinding(program, gl.getUniformBlockIndex(program, "Scene"), 0);
      gl.uniform1i(gl.getUniformLocation(program, "shadows"), 0);
      gl.uniform1i(gl.getUniformLocation(program, "picture"), 1);
      gl.uniform1i(gl.getUniformLocation(program, "things"), 2);
      for (const name of UNIFORMS) at[name] = gl.getUniformLocation(program, name);
    }
    gl.enable(gl.BLEND);
    state = "ready";
    return true;
  }

  function resize(width: number, height: number) {
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    gl.viewport(0, 0, width, height);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, shadowMap);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowSheet);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shadowMap, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  function begin({ width, height, above, lamp, reach, falloff: [near, middle, far], shadow }: Light) {
    numbers.set([width, height, above, 0, ...lamp, reach, 0, ...near, 0, ...middle, 0, ...far, 0, ...shadow, 0]);
    gl.bindBuffer(gl.UNIFORM_BUFFER, light);
    gl.bufferData(gl.UNIFORM_BUFFER, numbers, gl.DYNAMIC_DRAW);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, light);
    repainted = false;
    behind = false;
  }

  /** Sends a mesh to the graphics card, but only when it has changed. */
  function send(mesh: Mesh) {
    let sent = meshes.get(mesh);
    if (!sent) {
      sent = { corners: gl.createVertexArray(), buffers: [gl.createBuffer(), gl.createBuffer()], version: -1 };
      meshes.set(mesh, sent);
      gl.bindVertexArray(sent.corners);
      gl.bindBuffer(gl.ARRAY_BUFFER, sent.buffers[0]);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, sent.buffers[1]);
      for (const [place, size, type, from] of [[0, 2, gl.FLOAT, 0], [1, 2, gl.FLOAT, 8], [2, 4, gl.UNSIGNED_BYTE, 16], [3, 2, gl.UNSIGNED_BYTE, 20]]) {
        gl.enableVertexAttribArray(place);
        gl.vertexAttribPointer(place, size, type, type === gl.UNSIGNED_BYTE, BYTES, from);
      }
    }
    gl.bindVertexArray(sent.corners);
    if (sent.version === mesh.version) return;
    sent.version = mesh.version;
    gl.bindBuffer(gl.ARRAY_BUFFER, sent.buffers[0]);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.floats, gl.DYNAMIC_DRAW, 0, mesh.corners * SIZE);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.order, gl.DYNAMIC_DRAW, 0, mesh.length);
  }

  function draw([mesh, from, to]: Part) {
    if (from === to) return;
    send(mesh);
    gl.drawElements(gl.TRIANGLES, to - from, gl.UNSIGNED_INT, from * 4);
  }

  /** Sends what is new about the things that stand, and how they look in this picture. */
  function place({ stock, queue, places, camera, lamp, lampHeight }: Solids) {
    const { corners, order, records: count } = stock.length;
    if (sentVersion !== stock.version) {
      const isKnown = sentVersion === stock.sent && corners <= room.corners && order <= room.order;
      const from = isKnown && stock.sent >= 0 ? stock.changed : { corner: 0, index: 0 };
      gl.bindVertexArray(store.byModel);
      gl.bindBuffer(gl.ARRAY_BUFFER, store.corners);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, store.all);
      if (corners > room.corners || order > room.order) {
        room = { ...room, corners: Math.ceil(corners * 1.25), order: Math.ceil(order * 1.25) };
        gl.bufferData(gl.ARRAY_BUFFER, room.corners * CORNER_SIZE * 4, gl.DYNAMIC_DRAW);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, room.order * 4, gl.DYNAMIC_DRAW);
        for (const [list, elements] of [[store.byModel, store.all], [store.inOrder, store.queue]]) {
          gl.bindVertexArray(list);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, elements);
          for (const [slot, size, start] of [[0, 2, 0], [1, 2, 8], [2, 2, 16], [3, 4, 24]]) {
            gl.enableVertexAttribArray(slot);
            gl.vertexAttribPointer(slot, size, gl.FLOAT, false, CORNER_SIZE * 4, start);
          }
        }
        gl.bindVertexArray(store.byModel);
      }
      gl.bufferSubData(gl.ARRAY_BUFFER, from.corner * CORNER_SIZE * 4, stock.corners, from.corner * CORNER_SIZE, (corners - from.corner) * CORNER_SIZE);
      gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, from.index * 4, stock.order, from.index, order - from.index);
      sentVersion = stock.sent = stock.version;
    }
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, records);
    const rows = Math.ceil(count / RECORDS_IN_ROW);
    const wide = (RECORDS_IN_ROW * RECORD_SIZE) / 4;
    if (rows > room.rows) {
      room.rows = rows + 4;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, wide, room.rows, 0, gl.RGBA, gl.FLOAT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    }
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, wide, rows, gl.RGBA, gl.FLOAT, stock.records);
    gl.bindVertexArray(store.inOrder);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, queue.order, gl.DYNAMIC_DRAW, 0, queue.length);
    gl.useProgram(upright.program);
    gl.uniform4fv(upright.at.places!, places);
    gl.uniform4f(upright.at.camera!, camera.x, camera.y, camera.cx, camera.cy);
    gl.uniform4f(upright.at.beam!, lamp[0], lamp[1], lampHeight, 0);
  }

  const cover = () => gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  function show({ texture, box: [left, top, right, bottom] }: FloorPicture, { at }: Program) {
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform4f(at.frame!, left, top, right - left, bottom - top);
  }

  return {
    isReady,
    isBroken: () => state === "broken",
    resize,
    begin,
    knows: (name: string) => pictures.has(name),
    /** There are pictures that still have to be painted again. */
    isBehind: () => behind,

    /** Something painted in the usual way, for the floors. When its key changes it is painted again, but only one each time. */
    picture(name: string, key: string, box: Box, scale: number, paint: (g: CanvasRenderingContext2D) => void): FloorPicture {
      const known = pictures.get(name);
      if (known?.key === key) return known;
      if (known && repainted) {
        behind = true;
        return known;
      }
      repainted = true;
      const [left, top, right, bottom] = box;
      paper.canvas.width = Math.ceil((right - left) * scale);
      paper.canvas.height = Math.ceil((bottom - top) * scale);
      paper.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
      paint(paper);
      const texture = known?.texture ?? gl.createTexture();
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, paper.canvas);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const picture = { texture, box, key };
      pictures.set(name, picture);
      return picture;
    },

    /** Shadows go on a sheet of their own first, so they don't add up where they overlap. */
    shadows(parts: Part[], solids: Solids) {
      place(solids);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadowSheet);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(shapes.program);
      gl.blendEquation(gl.MAX);
      parts.forEach(draw);
      gl.useProgram(upright.program);
      gl.bindVertexArray(store.byModel);
      gl.uniform4f(upright.at.zoom!, solids.camera.focal, solids.camera.height, Mesh.blur, Mesh.blur);
      for (const { model, range: [from, to], isPeople } of solids.shadows) {
        gl.uniform4f(upright.at.fall!, isPeople ? 0 : 1, isPeople ? 1 : 0, 0, 1);
        if (to > from) gl.drawElements(gl.TRIANGLES, to - from, gl.UNSIGNED_INT, (model.firstIndex + from) * 4);
      }
      gl.blendEquation(gl.FUNC_ADD);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, shadowMap);
    },

    ground(part: Part) {
      gl.useProgram(ground.program);
      cover();
      gl.uniform4f(ground.at.how!, 0, 1, 0, 0);
      gl.uniform4f(ground.at.film!, 0, 0, 0, 0);
      draw(part);
    },

    floor(part: Part, { picture, strength, film, filmStrength }: FloorInk) {
      gl.useProgram(ground.program);
      cover();
      show(picture, ground);
      gl.uniform4f(ground.at.how!, strength, 0, 0, 0);
      gl.uniform4f(ground.at.film!, film[0] / 255, film[1] / 255, film[2] / 255, filmStrength);
      draw(part);
    },

    shapes(part: Part) {
      gl.useProgram(shapes.program);
      cover();
      draw(part);
    },

    /** Walls and furniture. */
    solids({ camera }: Solids, [from, to]: readonly [number, number]) {
      if (from === to) return;
      gl.useProgram(upright.program);
      cover();
      gl.uniform4f(upright.at.zoom!, camera.focal, camera.height, Mesh.soft, SNUG);
      gl.uniform4f(upright.at.fall!, 0, 0, 0, 0);
      gl.bindVertexArray(store.inOrder);
      gl.drawElements(gl.TRIANGLES, to - from, gl.UNSIGNED_INT, from * 4);
    },

    /** Light on top of what is there. At `knee`, a part of the radius, it is down to `level`. */
    glow(part: Part, knee: number, level: number) {
      gl.useProgram(glow.program);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
      gl.uniform4f(glow.at.how!, knee, level, 0, 0);
      draw(part);
    },

    label(part: Part, picture: FloorPicture) {
      gl.useProgram(label.program);
      cover();
      show(picture, label);
      draw(part);
    },

    veil(part: Part) {
      gl.useProgram(veil.program);
      gl.blendFunc(gl.DST_COLOR, gl.ZERO);
      draw(part);
    },
  };
}
