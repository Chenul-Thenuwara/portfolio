import { rgb, mix, type Rgb } from "./colour";
import { arc, area, box, centre, clockwise, disc, distance, rounded, smooth, TURN, type Point, type Shape } from "./geometry";
import type { RoomState } from "./state";

export type RoomId = "C" | "H" | "E" | "N" | "U" | "L";
export const ROOM_IDS: readonly RoomId[] = ["C", "H", "E", "N", "U", "L"];

/** Something standing on the floor: an outline pulled up to a height. */
export interface Solid {
  shape: Shape;
  /** The same with fewer corners, for when it is tiny on the screen. */
  rough: Shape;
  /** What its shadow is made of. Nobody sees soft corners there, because the edge is soft anyway. */
  dark: Shape;
  height: number;
  /** Where it starts, for things that stand on other things. */
  base: number;
  top: Rgb;
  side: Rgb;
  /** Things in one group are drawn together, in the order they are listed. */
  anchor: Point;
  order: number;
  /** Lit from inside, so the dark doesn't touch it. */
  glows: boolean;
}

/** A soft pool of light. */
export interface Glow {
  at: Point;
  z: number;
  radius: number;
  colour: Rgb;
  strength: number;
  /** Switched off by the visitor. */
  off?: boolean;
  /** How much of it shows by day, from 0 to 1. */
  day?: number;
}

export interface Room {
  id: RoomId;
  wall: number;
  thickness: number;
  floor: Rgb;
  /** The ground around the room while you visit it. */
  ground: Rgb;
  /** The ground behind the text that follows, where the floor is too dark to read on. */
  page?: Rgb;
  night: number;
  lampHeight: number;
  /** The space the room takes when you visit it, and how far it is turned by then. */
  view: { width: number; height: number; middle: Point; turn: number };
  /** With `few`, round walls have fewer corners. */
  outline: (state: RoomState, few: boolean) => Shape;
  furniture: readonly Solid[];
  /** The same with less in it, for when the room is tiny on the screen. */
  sketch?: readonly Solid[];
  /** Furniture that changes with what the visitor does. Only the garden gets other shapes, everything else other colours. */
  moving?: (state: RoomState, time: number) => Solid[];
  /** Its colours change with the time too. */
  flickers?: boolean;
  glows?: (state: RoomState, time: number) => Glow[];
}

/** How soft the corners of furniture are, at most. */
const SOFT = 0.13;

/** Boxes get soft corners. */
function soften(shape: Shape, few = false): Shape {
  const size = Math.min(SOFT, 0.36 * Math.min(distance(shape[0], shape[1]), distance(shape[1], shape[2])));
  return rounded(shape, size, few ? 1 : size < 0.05 ? 2 : 3).shape;
}

export function solid(shape: Shape, height: number, top: string | Rgb, side?: string | Rgb, extra?: Partial<Solid>): Solid {
  const outline = clockwise(shape);
  const isBox = outline.length === 4;
  const colour = typeof top === "string" ? rgb(top) : top;
  return {
    shape: isBox ? soften(outline) : outline,
    rough: isBox ? soften(outline, true) : outline.length > 20 ? outline.filter((_, i) => i % 2 === 0) : outline,
    dark: outline,
    height,
    base: 0,
    top: colour,
    side: side === undefined ? colour : typeof side === "string" ? rgb(side) : side,
    anchor: centre(outline),
    order: 0,
    glows: false,
    ...extra,
  };
}

/** Puts things on top of or right next to each other, first one at the bottom. */
export function group(at: Point, ...parts: Solid[]): Solid[] {
  return parts.map((part, order) => ({ ...part, anchor: at, order }));
}

const WHITE = "#ffffff";
const PLASTER = "#c9c2b8";

/* C, the cinema */

/** Each film is a list of scenes, and each scene has its own light. */
export const FILMS = [
  ["#ffd9a0", "#9fd4ff", "#ff9a7a", "#c9f0d0", "#f7f3e6"],
  ["#59a7ff", "#37e0d0", "#8f7bff", "#e9f4ff"],
  ["#ff5a36", "#ffb02e", "#ff7d9c", "#fff0c9"],
  ["#7fd66b", "#d9f08a", "#58b8a0", "#fdf6c4"],
].map((scenes) => scenes.map(rgb));

/** The light of a film: it holds one colour for a moment, then cuts to the next. */
export function filmLight(film: number, time: number): Rgb {
  const scenes = FILMS[film % FILMS.length];
  const t = time * 0.45;
  const scene = Math.floor(t);
  return mix(scenes[scene % scenes.length], scenes[(scene + 1) % scenes.length], smooth((t - scene) * 2.4 - 1));
}

/** The middle of the cinema screen, for the switch on top of it. */
export const SCREEN: { at: Point; z: number } = { at: [1.18, 0], z: 2.25 };

const FILM_SCREEN = solid(box(...SCREEN.at, 0.14, 3.1), SCREEN.z, "#ffffff", undefined, { glows: true });
const STAGE = solid(box(0.72, 0, 0.7, 3.3), 0.14, "#4a0d1a", "#30060f");

function seats(wide = 0.5): Solid[] {
  const rows: Solid[] = [];
  const first = 0.93;
  const aisle = Math.PI - 0.1;
  for (const radius of [2.96, 3.66, 4.36]) {
    const count = Math.floor((aisle - first) / (wide / radius));
    for (let i = 0; i <= count; i++) {
      const angle = first + ((aisle - first) * i) / count;
      for (const a of [angle, TURN - angle]) {
        const [c, s] = [Math.cos(a), Math.sin(a)];
        rows.push(
          ...group(
            [radius * c, radius * s],
            solid(box(radius * c, radius * s, 0.36, wide - 0.08, a), 0.32, "#e2374f", "#a3172f"),
            solid(box((radius + 0.2) * c, (radius + 0.2) * s, 0.1, wide - 0.06, a), 0.6, "#c4263f", "#8c1228"),
          ),
        );
      }
    }
  }
  return rows;
}

/* H, the home */

/** The four lamps at home, in the same order as in the state: table, bed, sofa, kitchen. */
export const HOME_LAMPS: readonly { at: Point; z: number; name: string }[] = [
  { at: [0, 0], z: 0.9, name: "Table lamp" },
  { at: [-2.1, -2.1], z: 1.2, name: "Bedroom lamp" },
  { at: [2.25, -1.95], z: 1.4, name: "Living room lamp" },
  { at: [-2.05, 2.9], z: 1.3, name: "Kitchen lamp" },
];

function lamp([x, y]: Point, height: number, foot = 0.13): Solid[] {
  return group(
    [x, y],
    solid(disc(x, y, foot), 0.08, "#3a2a1c", "#2a1d12"),
    solid(disc(x, y, 0.04), height - 0.3, "#3a2a1c", "#2a1d12"),
    solid(disc(x, y, 0.25), height, "#fff1cf", "#e8c98e", { base: height - 0.3 }),
  );
}

const PINE = "#23503f";
const PINE_DARK = "#163529";
const PEACH = "#f3b5a1";
const PEACH_DARK = "#c98672";
const WOOD = "#b9783a";
const WOOD_DARK = "#86521f";

function plant(x: number, y: number, size = 1): Solid[] {
  return group(
    [x, y],
    solid(disc(x, y, 0.2 * size), 0.3 * size, WHITE, PLASTER),
    solid(disc(x, y, 0.36 * size), 0.72 * size, "#3c7f3f", "#214d26"),
    solid(disc(x + 0.05, y - 0.05, 0.2 * size), 0.95 * size, "#5fa552", "#2f6b34"),
  );
}

const home: Solid[] = [
  ...group(
    [-2.3, -3.5],
    solid(box(-2.3, -4.58, 1.76, 0.16), 0.95, WOOD, WOOD_DARK),
    solid(box(-2.3, -3.5, 1.62, 2), 0.42, WHITE, PLASTER),
    solid(box(-2.7, -4.2, 0.66, 0.4), 0.56, "#dfe9e0", "#9fbda9"),
    solid(box(-1.9, -4.2, 0.66, 0.4), 0.56, "#dfe9e0", "#9fbda9"),
    solid(box(-2.3, -3.1, 1.68, 1.24), 0.5, PINE, PINE_DARK),
    solid(box(-2.3, -3.78, 1.68, 0.22), 0.52, "#9fbda9", "#6f8f7a"),
  ),
  solid(box(-2.66, -1.72, 1.24, 0.14), 1.8, WHITE, "#e7e2da"),
  ...group(
    [0, 0],
    solid(disc(0, 0, 0.72), 0.6, WHITE, "#d6cfc4"),
    solid(disc(0, 0, 0.04), 0.8, "#3a2a1c", "#2a1d12", { base: 0.6 }),
    solid(disc(0, 0, 0.23), 0.98, "#fff1cf", "#e8c98e", { base: 0.76 }),
  ),
  ...HOME_LAMPS.slice(1).flatMap(({ at, z }) => lamp(at, z)),
  ...[0, 1, 2, 3].map((i) => {
    const a = (i * Math.PI) / 2 + 0.78;
    return solid(disc(1.04 * Math.cos(a), Math.sin(a), 0.23), 0.38, PEACH, PEACH_DARK);
  }),
  ...group(
    [2.95, -3.4],
    solid(box(2.88, -3.4, 0.8, 2.3), 0.4, PINE, PINE_DARK),
    solid(box(2.78, -3.87, 0.56, 0.86), 0.5, "#2f6a54", PINE_DARK),
    solid(box(2.78, -2.93, 0.56, 0.86), 0.5, "#2f6a54", PINE_DARK),
    solid(box(2.88, -4.47, 0.8, 0.18), 0.6, "#1d4536", PINE_DARK),
    solid(box(2.88, -2.33, 0.8, 0.18), 0.6, "#1d4536", PINE_DARK),
    solid(box(3.19, -3.4, 0.18, 2.32), 0.82, "#2f6a54", PINE_DARK),
  ),
  solid(box(2.02, -3.4, 0.44, 0.96), 0.3, WOOD, WOOD_DARK),
  solid(box(1.42, -3.4, 0.1, 1.5), 0.9, "#1b2233", "#0f1422"),
  solid(box(-2.98, 1.5, 0.6, 0.6), 1.55, "#eef1f6", "#b9c4d8"),
  ...group(
    [-3, 3.3],
    solid(box(-3, 3.3, 0.56, 2.7), 0.72, WHITE, PLASTER),
    solid(box(-3, 3, 0.34, 0.62), 0.74, "#97a4bd", "#7685a3"),
  ),
  ...group(
    [-1.95, 4.4],
    solid(box(-2, 4.4, 1.3, 0.56), 0.72, WHITE, PLASTER),
    solid(box(-1.86, 4.4, 0.6, 0.42), 0.75, "#2a3246", "#1b2233"),
    solid(disc(-2, 4.4, 0.1), 0.77, "#8a94ad"),
    solid(disc(-1.72, 4.4, 0.1), 0.77, "#8a94ad"),
  ),
  solid(box(2.66, 1.95, 1.24, 0.14), 1.8, WHITE, "#e7e2da"),
  solid(box(2.3, 4.34, 1.7, 0.6), 0.64, WHITE, PLASTER),
  solid(disc(2.3, 3.62, 0.27), 0.42, PEACH, PEACH_DARK),
  solid(box(3.12, 2.95, 0.28, 1.5), 1.5, WOOD, WOOD_DARK),
  ...plant(1.66, 2.6, 0.8),
];

/* E, the office */

const DESKS: readonly Point[] = [
  [-2.1, -3.86], [-0.1, -3.86], [1.9, -3.86],
  [-2.1, -0.05], [-0.1, -0.05], [1.55, -0.05],
  [-2.1, 3.62], [-0.1, 3.62], [1.9, 3.62],
  [-2.1, -1.98],
];
export const LAPTOP_HEIGHT = 0.7;
export const laptopAt = (desk: number): Point => [DESKS[desk][0], DESKS[desk][1] - 0.02];

const office: Solid[] = [
  ...DESKS.flatMap(([x, y]) => [
    solid(disc(x, y + 0.7, 0.23), 0.38, "#1b2f5e", "#122046"),
    solid(box(x, y + 0.93, 0.42, 0.08), 0.7, "#24396e", "#122046"),
    solid(box(x, y, 1.3, 0.76), 0.6, WHITE, "#b9c4d8"),
  ]),
  ...plant(-2.72, 1.75, 0.9),
  solid(box(-1.75, 1.75, 0.6, 0.62), 0.85, "#dfe5ee", "#9aa7c2"),
];

const [ALARM, ALARM_LOW] = [rgb("#ff3b30"), rgb("#a3221b")];
const WORKING = rgb("#31c46b");

/** Only the colour of the screens changes. */
function laptops({ broken }: RoomState, time: number): Solid[] {
  const blink = Math.sin(time * 6) > -0.2 ? ALARM : ALARM_LOW;
  return LAPTOPS.map((part, i) => {
    if (!part.glows) return part;
    const colour = broken.includes(i >> 1) ? blink : WORKING;
    return { ...part, top: colour, side: colour };
  });
}

/** Two parts for each desk: the case and the screen. */
const LAPTOPS: readonly Solid[] = DESKS.flatMap((_, desk) => {
  const [x, y] = laptopAt(desk);
  return group(
    DESKS[desk],
    solid(box(x, y, 0.8, 0.52), 0.66, "#1d2a4a", "#141d36", { base: 0.6 }),
    solid(box(x, y, 0.68, 0.4), LAPTOP_HEIGHT, WORKING, undefined, { base: 0.66, glows: true }),
  ).map((part) => ({ ...part, order: part.order + 1 }));
});

/* N, the bedroom. Drawn standing up; it lies down while you fly in. */

export const NIGHT_LAMP: Point = [2.72, 0.5];

const bedroom: Solid[] = [
  ...group(
    [2.48, 2.95],
    solid(box(2.48, 4.5, 1.76, 0.16), 0.95, "#8f9ad0", "#5d69ab"),
    solid(box(2.48, 2.95, 1.64, 3), 0.42, "#e9edff", "#8f9ad0"),
    solid(box(2.48, 3.98, 1.2, 0.5), 0.6, "#ffffff", "#aab3e0"),
    solid(box(2.48, 2.35, 1.7, 1.84), 0.52, "#4a57a8", "#2c3673"),
    solid(box(2.48, 3.3, 1.7, 0.24), 0.54, "#7b87cf", "#3d4a96"),
  ),
  ...group(
    [2.48, 0.5],
    solid(box(2.48, 0.5, 1.06, 0.86), 0.66, "#8f9ad0", "#5d69ab"),
    solid(box(2.2, 0.5, 0.26, 0.5), 0.72, "#0b0e22", "#0b0e22", { base: 0.66 }),
    solid(box(2.2, 0.5, 0.12, 0.36), 0.73, "#ff5a4e", undefined, { base: 0.72, glows: true }),
  ),
  solid(box(2.48, -3.75, 1.5, 1.5), 1.5, "#6b77bd", "#3d4a96"),
  solid(box(1.92, 1.22, 0.3, 0.13), 0.08, PEACH, PEACH_DARK),
  solid(box(1.92, 1.42, 0.3, 0.13), 0.08, PEACH, PEACH_DARK),
];

/* U, the story track */

const TRACK_RADIUS = 2.35;
const TRACK_LEG = 5.8;
const TRACK_TURN = Math.PI * TRACK_RADIUS;
export const STORY_DOTS = 28;
export const BALL = { radius: 0.74, height: 0.62 };

/** A place on the track, from the start (0) to the end (1). */
export function trackAt(story: number): Point {
  const t = story * (2 * TRACK_LEG + TRACK_TURN);
  if (t < TRACK_LEG) return [-TRACK_RADIUS, t - 4.4];
  if (t > TRACK_LEG + TRACK_TURN) return [TRACK_RADIUS, 1.4 - (t - TRACK_LEG - TRACK_TURN)];
  const angle = Math.PI - (t - TRACK_LEG) / TRACK_RADIUS;
  return [TRACK_RADIUS * Math.cos(angle), 1.4 + TRACK_RADIUS * Math.sin(angle)];
}

/* L, the plot of land */

/** One step on the floor plan is three metres, and a perch is 25.29 square metres. */
const SQUARE_METRES = 9;
const PERCH = 25.2929;

function plot({ plot: { top, right } }: RoomState): Shape {
  return clockwise([[-3, top], [-0.4, top], [-0.4, 2.4], [right, 2.4], [right, 5], [-3, 5]]);
}

export const squareMetres = (state: RoomState) => Math.abs(area(plot(state))) * SQUARE_METRES;
export const perches = (state: RoomState) => squareMetres(state) / PERCH;
export const PLOT_WALL = 0.75;
export const plotHandles = ({ plot: { top, right } }: RoomState) => ({
  top: [-1.7, top] as Point,
  right: [right, 3.7] as Point,
});

function tree(x: number, y: number, size: number): Solid[] {
  return group(
    [x, y],
    solid(disc(x, y, 0.6 * size), 1.15 * size, "#2f6b34", "#214d26"),
    solid(disc(x + 0.08 * size, y - 0.06 * size, 0.42 * size), 1.5 * size, "#458c42", "#2a5c2e"),
    solid(disc(x + 0.14 * size, y - 0.1 * size, 0.22 * size), 1.75 * size, "#6aad55", "#3c7f3f"),
  );
}

function garden({ plot: { top, right } }: RoomState): Solid[] {
  const sign = Math.min(1.4, top + 1.5);
  return [
    ...group(
      [-1.7, sign],
      solid(box(-2.2, sign, 0.1, 0.1), 1.2, WHITE, "#d9d9d9"),
      solid(box(-1.2, sign, 0.1, 0.1), 1.2, WHITE, "#d9d9d9"),
      solid(box(-1.7, sign, 1.4, 0.14), 1.75, "#ff6a4d", "#e0452b", { base: 0.9 }),
    ),
    ...tree(-2.1, 3.95, 1),
    ...tree(right - 0.75, 4.15, 0.8),
    ...tree(-0.95, 1.7, 0.55),
  ];
}

/* The rooms */

const H_OUTLINE: Shape = [
  [-3.6, -5], [-1, -5], [-1, -1.35], [1, -1.35], [1, -5], [3.6, -5],
  [3.6, 5], [1, 5], [1, 1.35], [-1, 1.35], [-1, 5], [-3.6, 5],
];
const E_OUTLINE: Shape = [
  [-3.3, -5], [3.3, -5], [3.3, -2.6], [-0.9, -2.6], [-0.9, -1.2], [2.7, -1.2],
  [2.7, 1.2], [-0.9, 1.2], [-0.9, 2.6], [3.3, 2.6], [3.3, 5], [-3.3, 5],
];
const N_OUTLINE: Shape = [
  [-3.7, -5], [-1.25, -5], [1.3, 0.5], [1.3, -5], [3.7, -5],
  [3.7, 5], [1.25, 5], [-1.3, -0.5], [-1.3, 5], [-3.7, 5],
];
const cOutline = (steps: number): Shape => [
  ...arc(0, 0, 5, 0.74, TURN - 0.74, steps),
  ...arc(0, 0, 2.3, TURN - 0.74, 0.74, Math.round(steps * 0.6)),
];
const uOutline = (steps: number): Shape =>
  clockwise([
    [-3.6, -5], [-1.1, -5], ...arc(0, 1.4, 1.1, Math.PI, 0, Math.round(steps / 2)),
    [1.1, -5], [3.6, -5], ...arc(0, 1.4, 3.6, 0, Math.PI, steps),
  ]);
const [C_OUTLINE, C_ROUGH] = [80, 50].map(cOutline);
const [U_OUTLINE, U_ROUGH] = [52, 30].map(uOutline);

const WALL = 2.6;

export const ROOMS: Record<RoomId, Room> = {
  C: {
    id: "C",
    wall: 2.2,
    thickness: 0.32,
    floor: rgb("#8f1730"),
    ground: rgb("#3b1522"),
    night: 0.5,
    lampHeight: 8,
    view: { width: 9.4, height: 10.4, middle: [-0.5, 0], turn: 0 },
    outline: (_, few) => (few ? C_ROUGH : C_OUTLINE),
    furniture: [...seats(), STAGE],
    sketch: [...seats(0.9), STAGE],
    flickers: true,
    moving: ({ film }, time) => {
      const light = mix(filmLight(film, time), [255, 255, 255], 0.25);
      return [{ ...FILM_SCREEN, top: light, side: light }];
    },
    glows: ({ film }, time) => [{ at: [-0.6, 0], z: 0.6, radius: 4.6, colour: filmLight(film, time), strength: 0.45 }],
  },
  H: {
    id: "H",
    wall: WALL,
    thickness: 0.32,
    floor: rgb("#dd9a50"),
    ground: rgb("#ecd6b6"),
    night: 0,
    lampHeight: 9,
    view: { width: 7.8, height: 10.5, middle: [0, 0], turn: 0 },
    outline: () => clockwise(H_OUTLINE),
    furniture: home,
    glows: ({ lamps }) =>
      HOME_LAMPS.map(({ at, z }, i) => ({
        at,
        z,
        radius: i ? 2.7 : 3.1,
        colour: rgb(["#ffd08a", "#ffbf73", "#ffdca6", "#ffe6b8"][i]),
        strength: 0.8,
        off: !lamps[i],
        day: 0.75,
      })),
  },
  E: {
    id: "E",
    wall: WALL,
    thickness: 0.32,
    floor: rgb("#2b5bb0"),
    ground: rgb("#b7cbee"),
    night: 0,
    lampHeight: 9,
    view: { width: 7.2, height: 10.5, middle: [0, 0], turn: 0 },
    outline: () => clockwise(E_OUTLINE),
    furniture: office,
    flickers: true,
    moving: laptops,
    glows: ({ broken }) =>
      DESKS.map((_, desk) => ({
        at: laptopAt(desk),
        z: LAPTOP_HEIGHT,
        radius: 1.5,
        colour: rgb(broken.includes(desk) ? "#ff5a4e" : "#5fe39a"),
        strength: 0.4,
      })),
  },
  N: {
    id: "N",
    wall: 1.9,
    thickness: 0.32,
    floor: rgb("#1a2150"),
    ground: rgb("#121838"),
    night: 1,
    lampHeight: 8,
    view: { width: 10.4, height: 7.9, middle: [0, 0], turn: Math.PI / 2 },
    outline: () => clockwise(N_OUTLINE),
    furniture: bedroom,
    moving: ({ bedside }) =>
      group(
        [2.48, 0.5],
        ...(bedside
          ? [solid(disc(...NIGHT_LAMP, 0.29), 1.15, "#ffe2a0", "#ffc65c", { base: 0.8, glows: true })]
          : [solid(disc(...NIGHT_LAMP, 0.29), 1.15, "#7b87cf", "#4a57a8", { base: 0.8 })]),
      ).map((part) => ({ ...part, order: 9 })),
    glows: ({ bedside }) => [
      { at: NIGHT_LAMP, z: 1.1, radius: 3, colour: rgb("#ffc46a"), strength: 0.75, off: !bedside },
      { at: [-2.6, 1.4], z: 0.1, radius: 2.2, colour: rgb("#ff5a4e"), strength: 0.3 },
      { at: [-2.6, -1.4], z: 0.1, radius: 2.2, colour: rgb("#ff5a4e"), strength: 0.3 },
    ],
  },
  U: {
    id: "U",
    wall: WALL,
    thickness: 0.32,
    floor: rgb("#f0b41e"),
    ground: rgb("#f6dd92"),
    night: 0,
    lampHeight: 9,
    view: { width: 7.8, height: 10.5, middle: [0, 0], turn: 0 },
    outline: (_, few) => (few ? U_ROUGH : U_OUTLINE),
    furniture: [],
    glows: ({ story }) => [
      { at: trackAt(story), z: 0.6, radius: 2.6, colour: rgb("#ff8a5c"), strength: 0.6 },
      { at: [-2.35, -2.5], z: 0.2, radius: 2.4, colour: rgb("#ffd76a"), strength: 0.4 },
      { at: [2.35, -2.5], z: 0.2, radius: 2.4, colour: rgb("#ffd76a"), strength: 0.4 },
    ],
  },
  L: {
    id: "L",
    wall: PLOT_WALL,
    thickness: 0.16,
    floor: rgb("#6c9c47"),
    ground: rgb("#c5dca9"),
    page: rgb("#84b55c"),
    night: 0,
    lampHeight: 9,
    view: { width: 7.6, height: 10.8, middle: [0.3, -0.2], turn: 0 },
    outline: plot,
    furniture: [],
    moving: garden,
    glows: ({ plot: { top, right } }) => [
      { at: [-1.7, Math.min(1.4, top + 1.5)], z: 1, radius: 2.4, colour: rgb("#ffd58a"), strength: 0.6 },
      { at: [right - 1.6, 3.6], z: 0.4, radius: 2.4, colour: rgb("#ffe6b8"), strength: 0.5 },
    ],
  },
};

/** The whole name: where each letter stands, in two rows of three. */
export const NAME: { width: number; height: number; at: Record<RoomId, Point> } = {
  width: 26.6,
  height: 22.4,
  at: { C: [-7.95, -5.9], H: [1.05, -5.9], E: [9.65, -5.9], N: [-9.25, 5.9], U: [0.6, 5.9], L: [9.75, 5.9] },
};

/** The rectangle around the walls of a letter, on its own floor plan. */
export function boundsOf(id: RoomId, state: RoomState) {
  const outline = ROOMS[id].outline(state, true);
  const [xs, ys] = [outline.map(([x]) => x), outline.map(([, y]) => y)];
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return { middle: [(left + right) / 2, (top + bottom) / 2] as Point, width: right - left, height: bottom - top };
}
