import type { Rgb } from "./colour";
import type { Lens } from "./engine";
import type { Point, Shape } from "./geometry";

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
    this.makeRoom(n * 2, n * 9);
    const first = this.corners;
    const light = packLight(own);
    const single = typeof colour[0] === "number";
    let ink = single ? pack(colour as Rgb, alpha) : 0;

    let area = 0;
    for (let i = 0, before = n - 1; i < n; before = i++) area += xs[before] * ys[i] - xs[i] * ys[before];
    const side = area < 0 ? -1 : 1;
    const inner = (grow - soft) * side;
    const outer = (grow + soft) * side;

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
      this.corner(x + ox * inner, y + oy * inner, ink, light, u, v);
      this.corner(x + ox * outer, y + oy * outer, ink & 0xffffff, light, u, v);
      x = xs[next];
      y = ys[next];
      bx = ax;
      by = ay;
    }
    this.inside(first, 2, n, parts);
    this.strip(first, first + 1, n, 2);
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

const UNIFORMS = ["frame", "film", "how"] as const;

interface Program {
  program: WebGLProgram;
  at: Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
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

  const programs = [SHAPES, GROUND, GLOW, LABEL, VEIL].map((pixels): Program => {
    const program = gl.createProgram();
    for (const [kind, source] of [[gl.VERTEX_SHADER, CORNERS], [gl.FRAGMENT_SHADER, pixels]] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    return { program, at: { frame: null, film: null, how: null } };
  });
  const [shapes, ground, glow, label, veil] = programs;
  let state: "waiting" | "ready" | "broken" = "waiting";

  const light = gl.createBuffer();
  const numbers = new Float32Array(24);
  const meshes = new WeakMap<Mesh, { corners: WebGLVertexArrayObject; buffers: WebGLBuffer[]; version: number }>();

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

  const cover = () => gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  function show({ texture, box: [left, top, right, bottom] }: FloorPicture, { at }: Program) {
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform4f(at.frame, left, top, right - left, bottom - top);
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
    shadows(parts: Part[]) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadowSheet);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(shapes.program);
      gl.blendEquation(gl.MAX);
      parts.forEach(draw);
      gl.blendEquation(gl.FUNC_ADD);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, shadowMap);
    },

    ground(part: Part) {
      gl.useProgram(ground.program);
      cover();
      gl.uniform4f(ground.at.how, 0, 1, 0, 0);
      gl.uniform4f(ground.at.film, 0, 0, 0, 0);
      draw(part);
    },

    floor(part: Part, { picture, strength, film, filmStrength }: FloorInk) {
      gl.useProgram(ground.program);
      cover();
      show(picture, ground);
      gl.uniform4f(ground.at.how, strength, 0, 0, 0);
      gl.uniform4f(ground.at.film, film[0] / 255, film[1] / 255, film[2] / 255, filmStrength);
      draw(part);
    },

    shapes(part: Part) {
      gl.useProgram(shapes.program);
      cover();
      draw(part);
    },

    /** Light on top of what is there. At `knee`, a part of the radius, it is down to `level`. */
    glow(part: Part, knee: number, level: number) {
      gl.useProgram(glow.program);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
      gl.uniform4f(glow.at.how, knee, level, 0, 0);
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
