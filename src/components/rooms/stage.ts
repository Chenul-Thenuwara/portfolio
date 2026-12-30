import { festivalNow } from "@/data/festivals";
import { Party } from "../festivals/party";
import { layoutWord } from "./alphabet";
import { contrast, css, luminance, mix, rgb, under, type Rgb } from "./colour";
import { Crowd, type Area } from "./crowd";
import { drawScene, Lens, wallsOf, type Block, type PlacedRoom } from "./engine";
import { clamp, distance, lerp, roundedBox, smooth, triangles, type Point, type Shape } from "./geometry";
import {
  BALL,
  boundsOf,
  filmLight,
  HOME_LAMPS,
  LAPTOP_HEIGHT,
  laptopAt,
  NAME,
  NIGHT_LAMP,
  PLOT_WALL,
  plotHandles,
  ROOM_IDS,
  ROOMS,
  SCREEN,
  trackAt,
  type RoomId,
} from "./letters";
import { Mesh, openPaintbox, type Painter } from "./paint";
import { getRoomState, setPlace, type RoomState } from "./state";
import { startWheel } from "./wheel";

/**
 * Draws the ground behind the page and reads the page to know what to draw:
 *
 *   data-shot="name | room | floor | ground"  what the camera does while this part is on screen
 *   data-frame                                the box the camera fits its subject into
 *   data-text                                 text that shows only while the camera is at its shot
 *   data-word                                 a heading that stands up as block letters
 *   data-slab                                 a picture that stands up as a block, with its height in px
 *   data-opens                                a picture that opens out of a thing in a room
 *   data-spot                                 a control that sits on top of a thing in a room
 */
export interface Stage {
  /** The page changed: read it again and fly there. */
  refresh: () => void;
  stop: () => void;
}

const DAY_GROUND = rgb("#cbd3dc");
const EVENING_GROUND = rgb("#1d2450");
const NIGHT_GROUND = rgb("#10142c");
/** The two text colours, as in globals.css. */
const DARK_INK = rgb("#1b2233");
const LIGHT_INK = rgb("#f3f5fc");
const WHITE = rgb("#ffffff");
const BLACK = rgb("#000000");
const REFERENCE_WALL = 2.6;
/** Text that the people on the ground walk around. */
const TEXT = "h1, h2, h3, p, ul, dl, table, figcaption";

const FLIGHT = 1000;
const ENTRANCE = 1700;
/** The part of a flight after which the page comes back. */
const LANDING = 0.5;
/** After this long without a sign of life everything stands still, in ms. */
const ASLEEP = 45_000;
/** When nobody holds the lamp it moves slowly, so its light needs to change only this often, in ms. */
const DRIFT = 33;
/** Longer than this for one picture is too slow, in ms. It takes this many of them to be sure. */
const TOO_LONG = 28;
const SURE = 45;
/** A device that was only busy with something else for a while gets everything back, but not again and again. */
const QUICK = 19;
const SURE_AGAIN = 240;
const CHANCES = 3;
/** A link that was clicked this long ago is why the page moves now, in ms. */
const ON_THE_WAY = 1500;
/** Screens in a second. From the first number on, the camera takes a short cut. At the second one it takes the shortest. */
const RUSH = [4, 12] as const;
/** The standing blocks under pictures show about this much of their side, in px. */
const SIDE = 40;
/** On screens this low, rooms are as tall as their text. The same as in globals.css. */
const LOW = 360;
/** A room first scrolls along with the page for this many screens, so there is time to read and play. Phones have the text at the bottom. */
const READING = { wide: 0.15, narrow: 0.25, evening: 0.2 } as const;

/** Everything about the picture that can glide from one state to the next. */
interface Look {
  x: number;
  y: number;
  cx: number;
  cy: number;
  scale: number;
  turn: number;
  up: number[];
  lit: number;
  ground: Rgb;
  night: number;
  lampHeight: number;
}

/** From where to where something goes on the page. */
interface Span {
  top: number;
  bottom: number;
}

type Kind = "name" | "room" | "floor" | "ground";

interface Shot extends Span {
  kind: Kind;
  room: RoomId | null;
  evening: boolean;
  /** Between these scroll positions the camera stays at this shot, and what it shows moves with the page. */
  from: number;
  to: number;
  element: HTMLElement;
  frame: HTMLElement;
  texts: HTMLElement[];
  /** How much of its text shows, from 0 to 1. */
  shown: number;
  /** When its text goes, as parts of the way to the next shot. */
  leaving: readonly [start: number, end: number];
  /** Its text is longer than the screen, so it scrolls by and doesn't have to make room for anything. */
  long: boolean;
  /** Everything in it moves with the page. */
  loose: boolean;
}

const LEAVING: Record<Kind, Shot["leaving"]> = {
  name: [0.02, 0.26],
  room: [0.12, 0.5],
  floor: [-0.15, 0.1],
  ground: [-0.15, 0.1],
};

interface Word extends Span, Letters {
  element: HTMLElement;
  shot: Shot | undefined;
}

interface Letters {
  pieces: Shape[];
  /** The triangles of each piece. */
  parts: number[][];
}

/** Cutting letters into triangles takes a while, so it happens only once for every word. */
const cut = new Map<string, Letters>();

function lettersOf(word: string): Letters {
  let letters = cut.get(word);
  if (!letters) {
    const { pieces } = layoutWord(word);
    cut.set(word, (letters = { pieces, parts: pieces.map(triangles) }));
  }
  return letters;
}

interface Picture extends Span {
  slot: HTMLElement;
  face: HTMLElement;
  height: number;
  radius: number;
  opens: RoomId | null;
  /** From 0 to 1: a picture that is also a link comes up a little under the pointer. */
  lift: number;
  shot: Shot | undefined;
}

/** A picture on its way out of a room. */
interface Opening {
  x: number;
  y: number;
  w: number;
  h: number;
  radius: number;
  /** How far it is, from 0 to 1. */
  open: number;
  shown: number;
}

let lens = new Lens(0, 0, 0, 0, 1000, 20);
/** How far each letter is turned. */
const turns: number[] = ROOM_IDS.map(() => 0);
const turnOf = (room: RoomId) => turns[ROOM_IDS.indexOf(room)];

/** From a room's floor plan to the plan with all six letters. */
function onPlan(room: RoomId, [x, y]: Point): Point {
  const [ox, oy] = NAME.at[room];
  const angle = turnOf(room);
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return [ox + x * c - y * s, oy + x * s + y * c];
}

/** Turns a pointer position into a place on a room's floor plan. */
export function pointIn(room: RoomId, clientX: number, clientY: number, z: number): Point {
  const [x, y] = lens.toWorld([clientX, clientY], z);
  const [ox, oy] = NAME.at[room];
  const angle = -turnOf(room);
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return [(x - ox) * c - (y - oy) * s, (x - ox) * s + (y - oy) * c];
}

/** The thing in each room that the first picture opens out of, as it looks from above. */
function opener(room: RoomId, state: RoomState): { at: Point; w: number; h: number; z: number; round: boolean } {
  switch (room) {
    case "C":
      return { at: SCREEN.at, w: 0.14, h: 3.1, z: SCREEN.z, round: false };
    case "H":
      return { at: [0, 0], w: 1.44, h: 1.44, z: 0.6, round: true };
    case "E":
      return { at: laptopAt(4), w: 0.68, h: 0.4, z: LAPTOP_HEIGHT, round: false };
    case "N":
      return { at: [-2.5, 0], w: 9.3, h: 1.75, z: 0, round: false };
    case "U":
      return { at: trackAt(state.story), w: BALL.radius * 2, h: BALL.radius * 2, z: BALL.height, round: true };
    case "L": {
      const { top } = state.plot;
      return { at: [-1.7, (top + 5) / 2], w: 2.28, h: 4.7 - top, z: 0, round: false };
    }
  }
}

export function startStage(canvas: HTMLCanvasElement): Stage {
  const root = document.documentElement;
  const paintbox = openPaintbox(canvas);
  if (!paintbox) {
    root.dataset.flat = "";
    return { refresh() {}, stop() {} };
  }

  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  const wheel = startWheel();
  let font = "sans-serif";

  let width = 0;
  let height = 0;
  /** The canvas starts this much above the screen. Only on touch screens. */
  let above = 0;
  /** It moves with the page right now. */
  let rides = false;
  let screen = 0;
  let barHeight = 64;
  let ratio = 1;
  let unit = 60;
  let stale = true;

  let shots: Shot[] = [];
  let words: Word[] = [];
  let pictures: Picture[] = [];
  /** Keeps itself up to date: some controls come and go with what the visitor does. */
  const spots = document.getElementsByClassName("spot") as HTMLCollectionOf<HTMLElement>;
  /** Text and pictures that are on the screen right now. */
  const seen = new Set<Element>();
  const sight = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) seen[isIntersecting ? "add" : "delete"](target);
    // People keep out of the text. When nothing moves, that needs a new picture.
    if (calm.matches) drawn = "";
  });

  /*
   * For every picture the page is read first and changed at the end.
   * In turns, the browser would have to work out the page again and again.
   */
  const boxes = new Map<Element, DOMRect>();
  const boxOf = (element: Element): DOMRect => {
    let box = boxes.get(element);
    if (!box) boxes.set(element, (box = element.getBoundingClientRect()));
    return box;
  };
  const changes: (() => void)[] = [];
  const dresses = new WeakMap<HTMLElement, string>();
  const dress = (element: HTMLElement, style: string) => {
    if (dresses.get(element) === style) return;
    dresses.set(element, style);
    changes.push(() => {
      element.style.cssText = style;
    });
  };

  const crowd = new Crowd();
  const today = festivalNow();
  const party = today && new Party(today);
  const theme = party?.theme;
  if (today && theme) {
    crowd.dressUp(theme);
    root.dataset.festival = today.festival.id;
    root.toggleAttribute("data-dusk", Boolean(theme.night));
  }
  let area: Area = { left: 0, top: 0, right: 0, bottom: 0 };

  let look: Look | null = null;
  let jump: { from: Look; start: number; length: number; flight: number } | null = null;
  let scroll = window.scrollY;
  let lastScroll = scroll;
  let pageChanged = false;
  /** When a link was clicked that may go to another part of the page. */
  let departure = -Infinity;
  /** From 0 to 1: how much of a hurry the visitor is in. */
  let rush = 0;

  let pointer: Point | null = null;
  let release = 0;
  let lastSign = performance.now();
  let lamp: Point | null = null;
  /** Where the lamp was when its light was last drawn. */
  let light: Point = [0, 0];
  let lastLight = 0;
  let walk = 0;
  /** This device can't keep up, so there is less to draw. */
  let slow = paintbox.slow;
  let pace = 0;
  let timed = 0;
  let chances = paintbox.slow ? 0 : CHANCES;
  let dark = root.dataset.lights === "off" ? 1 : 0;
  const lifts = ROOM_IDS.map(() => 0);

  let frame = 0;
  let last = 0;
  let time = 0;
  let paint: Painter | null = null;
  let drawn = "";
  let drawnState: RoomState | null = null;
  let version = 0;
  let bar = "";
  let barGround = "";
  let lastCover = 0;

  /* Reading the page */

  const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];

  function measure() {
    stale = false;
    above = -parseFloat(getComputedStyle(canvas).top) || 0;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    screen = window.innerHeight;
    barHeight = document.querySelector<HTMLElement>(".site-header")?.offsetHeight ?? 64;
    ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(5e6 / Math.max(1, width * height)));
    if (slow) ratio = Math.max(Math.min(ratio, 1), ratio * 0.75);
    paint?.resize(Math.round(width * ratio), Math.round(height * ratio));
    Mesh.soft = 0.5 / ratio;
    Mesh.blur = Math.max(Mesh.soft, 1.6);
    unit = Math.min(width / 9, (height - 2 * above) / 11);
    drawn = "";

    const spanOf = (element: Element): Span => {
      const { top, bottom } = element.getBoundingClientRect();
      return { top: top + window.scrollY, bottom: bottom + window.scrollY };
    };
    let earliest = -Infinity;
    const parts = all("[data-shot]");
    shots = parts.map((element, i) => {
      const kind = element.dataset.shot as Kind;
      const span = spanOf(element);
      const { top, bottom } = span;
      const first = i === 0;
      const last = i === parts.length - 1;
      const more = Math.max(0, bottom - top - screen);
      const reading = screen * (width <= 760 ? READING.narrow : READING.wide);
      const [from, to] = {
        name: [first ? -Infinity : top - 4, top + more + (first ? 0 : screen * READING.evening)],
        room: [first ? -Infinity : top - 4, last ? Infinity : top + more * 0.7 + reading],
        floor: [top - screen * 0.2, bottom - screen * 0.5],
        ground: [first ? -Infinity : top - screen * 0.5, last ? Infinity : bottom - screen * 0.45],
      }[kind];
      const evening = element.hasAttribute("data-evening");
      const start = first && kind === "room";
      const shot: Shot = {
        kind,
        room: (element.dataset.room as RoomId) ?? null,
        evening,
        ...span,
        from: Math.max(from, earliest),
        to: Math.max(to, from, earliest),
        element,
        frame: element.querySelector<HTMLElement>("[data-frame]") ?? element,
        texts: [...element.querySelectorAll<HTMLElement>("[data-text]")],
        shown: 1,
        leaving: start ? [0.6, 1] : evening ? [0, 0.5] : kind === "room" && width <= 760 ? [0.05, 0.35] : LEAVING[kind],
        long: (kind === "room" || evening) && (more > screen * 0.05 || screen <= LOW),
        loose: !element.querySelector(".room-side") || getComputedStyle(element.querySelector(".room-side")!).position !== "sticky",
      };
      earliest = shot.to + 1;
      return shot;
    });
    const shotOf = (element: Element) => shots.find(({ texts }) => texts.some((text) => text.contains(element)));

    words = all("[data-word]").map((element) => ({
      ...spanOf(element),
      ...lettersOf(element.dataset.word ?? ""),
      element,
      shot: shotOf(element),
    }));
    pictures = all("[data-slab]").map((slot) => ({
      ...spanOf(slot),
      slot,
      face: (slot.firstElementChild as HTMLElement) ?? slot,
      height: Number(slot.dataset.slab) || 24,
      radius: Number(slot.dataset.radius) || 0,
      opens: (slot.dataset.opens as RoomId) ?? null,
      lift: 0,
      shot: shotOf(slot),
    }));
    sight.disconnect();
    seen.clear();
    for (const element of all(`:is(main, .site-footer) :is(${TEXT}, img)`)) sight.observe(element);

    area = streets();
    const most = (width <= 760 ? 56 : 110) * (slow ? 0.6 : 1);
    const walls = wallsOf(ROOM_IDS.map((id) => placed(id, 0)), getRoomState());
    crowd.settle(area, walls, most);
    if (party && plan) party.settle({ ...plan, area, walls });
  }

  const placed = (id: RoomId, up: number): PlacedRoom => ({
    id,
    at: NAME.at[id],
    turn: turnOf(id),
    up,
    lift: 0,
    lit: 0,
  });

  /** What the first screen shows, and where its text is. Pages without the name have none. */
  let plan: { view: Area; texts: Area[] } | null = null;

  /** All the ground that shows around the name, and a little more. */
  function streets(): Area {
    const shot = shots.find(({ kind }) => kind === "name");
    let look = { cx: width / 2, cy: screen / 2, scale: Math.min(width / NAME.width, screen / NAME.height) * 0.8 };
    if (shot) {
      const box = shot.frame.getBoundingClientRect();
      look = {
        cx: box.left + box.width / 2,
        cy: box.top + window.scrollY - shot.top + box.height / 2,
        scale: Math.max(1, Math.min(box.width / NAME.width, box.height / NAME.height)),
      };
    }
    const seenFrom = (left: number, top: number, right: number, bottom: number): Area => ({
      left: (left - look.cx) / look.scale,
      right: (right - look.cx) / look.scale,
      top: (top - look.cy) / look.scale,
      bottom: (bottom - look.cy) / look.scale,
    });
    plan = shot
      ? {
          view: seenFrom(0, 0, width, screen),
          texts: [
            seenFrom(0, -400, width, barHeight),
            ...shot.texts.map((text) => {
              const { left, top, right, bottom } = text.getBoundingClientRect();
              const page = window.scrollY - shot.top;
              return seenFrom(left - 12, top + page - 12, right + 12, bottom + page + 12);
            }),
          ],
        }
      : null;
    const more = 4;
    const { left, right, top, bottom } = seenFrom(0, 0, width, screen);
    return { left: left - more, right: right + more, top: top - more, bottom: bottom + more };
  }

  /** Where text covers the ground, seen from the ground. */
  function textOnGround(): Area[] {
    // A person is about this tall from above, so nobody hangs over the edge of the text.
    const pad = Math.max(20, lens.scale() * 0.75);
    const bar = { left: 0, right: width, top: -400, bottom: barHeight };
    const texts = [...seen].filter((element) => element.tagName !== "IMG").map(boxOf);
    return [bar, ...texts].map((box) => {
      const [left, top] = lens.toWorld([box.left - pad, box.top - pad]);
      const [right, bottom] = lens.toWorld([box.right + pad, box.bottom + pad]);
      return { left, top, right, bottom };
    });
  }

  function moveCrowd(dt: number, awake: boolean, state: RoomState) {
    const covered = textOnGround();
    if (party) {
      party.covered = covered;
      party.calm = calm.matches;
      party.sparse = slow;
    }
    const busy = ([x, y]: Point) =>
      covered.some((box) => x > box.left && x < box.right && y > box.top && y < box.bottom);
    if (calm.matches) crowd.still(busy);
    else if (awake && lamp) {
      const walls = wallsOf(ROOM_IDS.map((id) => placed(id, 0)), state);
      const under = lens.toWorld(lamp);
      crowd.walk(dt, { area, walls: party ? [...walls, ...party.obstacles] : walls, lamp: under, busy });
      party?.step(dt, time, under, crowd.people, Math.min(...look!.up) > 0.9);
    }
  }

  /* What the camera does */

  /** The frame moves with the page, so the camera also arrives and leaves at the speed of the page. */
  function fit({ frame }: Shot, w: number, h: number) {
    const box = boxOf(frame);
    return {
      cx: box.left + box.width / 2,
      cy: box.top + box.height / 2,
      scale: Math.max(1, Math.min(box.width / w, box.height / h)),
    };
  }

  const only = (room: RoomId | null) => ROOM_IDS.map((id) => (id === room ? 1 : 0));

  function lookOf(index: number): Look {
    const shot = shots[index];
    const empty: Look = {
      x: 0,
      y: 0,
      cx: width / 2,
      cy: screen / 2,
      scale: unit,
      turn: 0,
      up: only(null),
      lit: 0,
      ground: DAY_GROUND,
      night: 0,
      lampHeight: 9,
    };
    if (!shot) return empty;

    if (shot.kind === "name") {
      return {
        ...empty,
        ...fit(shot, NAME.width, NAME.height),
        up: ROOM_IDS.map(() => 1),
        lit: shot.evening || theme?.night ? 1 : 0,
        ground: (shot.evening && !theme?.night ? null : theme?.ground) ?? (shot.evening ? EVENING_GROUND : DAY_GROUND),
        night: theme?.night ?? (shot.evening ? 0.8 : 0),
        lampHeight: theme?.noon && !shot.evening ? 34 : 15,
      };
    }

    const room = shot.room && ROOMS[shot.room];
    if (shot.kind === "ground") {
      const colours = { ground: room ? room.ground : DAY_GROUND, night: room ? room.night : 0, lit: 0 };
      const before = index > 0 ? lookOf(index - 1) : null;
      const gone = !before || before.cy < -screen * 0.7;
      return gone ? { ...empty, ...colours } : { ...before, ...colours };
    }

    if (!room) return empty;
    const [ox, oy] = NAME.at[room.id];
    const { middle, turn, width: w, height: h } = room.view;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const at = ([x, y]: Point) => ({ x: ox + x * c - y * s, y: oy + x * s + y * c });
    if (shot.kind === "room") {
      return {
        ...empty,
        ...fit(shot, w, h),
        ...at(middle),
        turn,
        up: only(room.id),
        ground: room.ground,
        night: room.night,
        lampHeight: room.lampHeight,
      };
    }
    const entrance = shots.findIndex((other) => other.kind === "room" && other.room === room.id);
    return {
      ...empty,
      ...at(opener(room.id, getRoomState()).at),
      scale: (entrance >= 0 ? lookOf(entrance).scale : unit) * 1.7,
      turn,
      ground: room.page ?? room.floor,
      night: room.night * 0.6,
      lampHeight: room.lampHeight,
    };
  }

  /** The shot at a scroll position, and how much of the way from the one before is done. */
  function placeAt(position: number): { i: number; t: number } {
    let i = 0;
    while (i < shots.length - 1 && position > shots[i].to) i++;
    if (i === 0 || position >= shots[i].from) return { i, t: 1 };
    const start = shots[i - 1].to;
    const t = clamp((position - start) / Math.max(1, shots[i].from - start));
    return calm.matches ? { i: t < 0.5 ? i - 1 : i, t: 1 } : { i, t };
  }

  function lookAt(position: number): Look {
    const { i, t } = placeAt(position);
    if (t === 1) return lookOf(i);
    const [a, b] = [shots[i - 1], shots[i]];
    return blend(lookOf(i - 1), lookOf(i), t, a.room !== b.room && b.kind !== "ground" ? 1 : 0);
  }

  /** Text comes while the camera arrives and goes before the letters of the next shot come up. */
  function showTexts() {
    const { i, t } = placeAt(scroll);
    shots.forEach((shot, n) => {
      const next = shots[n + 1];
      let shown = n === i ? clamp((t - 0.45) / 0.25) : 0;
      if (shot.long) shown = 1;
      else if (next && !calm.matches && (n === i || n === i - 1)) {
        const [start, end] = shot.leaving;
        const gone = (scroll - shot.to) / Math.max(1, next.from - shot.to);
        shown = Math.min(n === i ? shown : 1, 1 - clamp((gone - start) / (end - start)));
      }
      if (shown === shot.shown) return;
      shot.shown = shown;
      changes.push(() => {
        for (const { style } of shot.texts) {
          style.opacity = shown === 1 ? "" : shown.toFixed(3);
          style.pointerEvents = shown < 0.3 ? "none" : "";
        }
      });
    });
  }

  /* One frame */

  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    const length = now - last;
    const dt = Math.min(0.05, length / 1000);
    last = now;
    const rolling = wheel.roll(dt);
    if (paintbox!.isBroken()) {
      stop();
      root.dataset.flat = "";
      return;
    }
    const ready = paintbox!.painter();
    if (ready !== paint) {
      paint = ready;
      stale = true;
      if (!paint) delete root.dataset.stage;
    }
    // Nothing to draw with yet, a picture covers the whole screen, or the page is being printed.
    if (!paint || document.querySelector("dialog[open]") || !canvas.clientWidth) return;
    boxes.clear();
    if (stale || canvas.clientWidth !== width || canvas.clientHeight !== height || window.innerHeight !== screen) measure();

    const position = window.scrollY;
    const moved = Math.abs(position - lastScroll) / screen;
    lastScroll = position;
    if (moved) lastSign = now;
    const awake = now - lastSign < ASLEEP && !calm.matches;
    if (awake) time += dt;

    // Links fly to their place. However else the page moves, it never goes out of sight.
    const leap = moved > 1.2;
    const flies = pageChanged || (leap && now - departure < ON_THE_WAY);
    pageChanged = false;
    if (flies && look && !calm.matches) jump = { from: look, start: now, length: FLIGHT, flight: 1 };
    const hurry = clamp((moved / Math.max(dt, 0.004) - RUSH[0]) / (RUSH[1] - RUSH[0]));
    rush = flies || calm.matches ? 0 : Math.max(rush * Math.exp(-dt * 5), hurry);

    const follow = rolling || leap || flies || calm.matches ? 1 : 1 - Math.exp(-dt * 22);
    scroll = Math.abs(position - scroll) < 0.2 ? position : lerp(scroll, position, follow);

    const target = lookAt(scroll);
    if (jump && jump.start === now && sameView(jump.from, target)) jump = null;
    if (!look && !calm.matches) {
      const from = { ...target, up: only(null), scale: target.scale * 0.94 };
      jump = { from, start: now, length: ENTRANCE, flight: 0 };
    }
    let landed = 1;
    if (jump) {
      const t = (now - jump.start) / jump.length;
      landed = clamp((t - LANDING) / (1 - LANDING));
      look = t < 1 ? blend(jump.from, target, t, jump.flight) : target;
      if (t >= 1) jump = null;
    } else {
      look = look && rush > 0.01 ? between(look, target, lerp(1, 1 - Math.exp(-dt * 7), rush)) : target;
    }
    const flying = Boolean(jump?.flight) && landed === 0;
    if (flying !== root.hasAttribute("data-flying")) changes.push(() => root.toggleAttribute("data-flying", flying));
    checkPace(length, moved > 0 || jump !== null);

    const off = root.dataset.lights === "off" ? 1 : 0;
    dark = Math.abs(off - dark) < 0.004 || calm.matches ? off : lerp(dark, off, 1 - Math.exp(-dt * 6));
    const night = Math.max(look.night, dark * 0.95);
    const ground = mix(look.ground, mix(NIGHT_GROUND, look.ground, 0.22), dark * (1 - look.night * 0.8));

    if (awake && !(slow && !jump)) walk += dt * 0.42;
    const goal: Point = pointer ?? [
      width * (0.5 + 0.3 * Math.cos(walk - 2.2)),
      screen * (0.46 + 0.3 * Math.sin(walk - 2.2)),
    ];
    lamp = lamp && !calm.matches ? towards(lamp, goal, 1 - Math.exp(-dt * (pointer ? 11 : 2.5))) : goal;
    if (pointer || jump || now - lastLight > DRIFT) {
      light = lamp;
      lastLight = now;
    }

    const glide = (from: number, to: number) => (Math.abs(to - from) < 0.01 ? to : lerp(from, to, 1 - Math.exp(-dt * 9)));
    // Letters that don't stand straight do so only while all of them are there.
    const all = smooth((Math.min(...look.up) - 0.5) * 2);
    ROOM_IDS.forEach((id, i) => {
      turns[i] = (id === "N" ? look!.turn : 0) + (party?.turnOf(i) ?? 0) * all;
    });
    const focal = unit * 12.4;
    lens = new Lens(look.x, look.y, look.cx, look.cy, focal, focal / look.scale + REFERENCE_WALL);

    const letter = document.querySelector<HTMLElement>(".spot-letter:is(:hover, :focus)")?.dataset.spot;
    const link = document.querySelector("[data-slab] > a:is(:hover, :focus-visible)");
    ROOM_IDS.forEach((id, i) => {
      lifts[i] = glide(lifts[i], letter === `letter-${id}` ? 1 : 0);
    });
    party?.point(ROOM_IDS.findIndex((id) => letter === `letter-${id}`));
    for (const picture of pictures) picture.lift = glide(picture.lift, picture.face === link ? 1 : 0);

    const state = getRoomState();
    showTexts();
    const blocks = landed > 0 ? standingBlocks(state, smooth(landed), position) : [];
    placeSpots(state);
    reportPlace(position);
    colourBar(ground, night);
    if (now - lastCover > (slow ? 300 : 100)) {
      lastCover = now;
      coverBar(look, ground, night, state);
    }

    const cinema = look.up[0] > 0.01 && (night > 0.05 || look.lit > 0) ? css(filmLight(state.film, time)) : "";
    const helpdesk = look.up[2] > 0.01 && state.broken.length > 0 && Math.sin(time * 6) > -0.2;
    const standing = Math.max(...look.up);
    if (standing > 0.01) moveCrowd(dt, awake, state);
    if (above) {
      // In a flight the letters have a way of their own. And a page that moves very fast would leave the canvas behind.
      const { i, t } = placeAt(scroll);
      rides = t === 1 && !jump && Boolean(shots[i]?.loose) && moved * screen < above * (rides ? 0.5 : 0.25);
      dress(canvas, rides ? `position:absolute;transform:translateY(${position}px)` : "");
    }
    for (const change of changes) change();
    changes.length = 0;

    if (state !== drawnState) version++;
    drawnState = state;
    const still = [
      ...[look.x, look.y, look.cx, look.cy, look.scale, ...turns, look.lit, night, ...look.up, ...lifts].map((n) => n.toFixed(3)),
      ...[...ground, ...light].map((n) => n.toFixed(1)),
      cinema,
      helpdesk,
      version,
      party?.version,
      new Date().getMinutes(),
      ratio,
      font,
    ].join();
    const picture = [
      still,
      ...blocks.map(({ shapes, height, strength }) => `${shapes[0][0]} ${height} ${strength}`),
      standing > 0.01 ? `${time} ${position}` : "",
    ].join();
    if (picture === drawn) return;
    drawn = picture;

    const { up, lit } = look;
    const done = drawScene(paint, {
      still,
      width,
      height,
      above,
      detail: Math.min(unit * ratio, 160),
      ground,
      night,
      lamp: light,
      reach: Math.hypot(width, screen) * lerp(0.72, 0.6, night),
      lens,
      lampHeight: look.lampHeight,
      rooms: ROOM_IDS.map((id, i) => ({
        id,
        at: NAME.at[id],
        turn: turns[i],
        up: up[i],
        lift: lifts[i],
        lit: Math.max(lit, dark * 0.35),
      })),
      people: crowd.people,
      crowd: standing,
      blocks,
      blockLens: new Lens(width / 2, screen / 2, width / 2, screen / 2, unit * 15.5, unit * 15.5),
      blockLampHeight: unit * 9,
      state,
      time,
      font,
      party,
    });
    if (!done) drawn = "";
    if (!root.dataset.stage) root.dataset.stage = "ready";
  }

  /** A device that can't keep up while the camera moves gets a simpler picture. */
  function checkPace(length: number, moving: boolean) {
    if ((slow && !chances) || !moving || length > 250) return;
    pace = lerp(pace || length, length, 0.06);
    if (++timed < (slow ? SURE_AGAIN : SURE) || (slow ? pace > QUICK : pace < TOO_LONG)) return;
    if (slow) chances--;
    slow = !slow;
    stale = true;
    timed = 0;
  }

  /* Headings and pictures */

  function standingBlocks(state: RoomState, strength: number, position: number): Block[] {
    const blocks: Block[] = [];
    const near = ({ top, bottom }: Span) => bottom > position - screen && top < position + 2 * screen;
    for (const { element, pieces, parts, shot } of words.filter(near)) {
      const own = strength * (shot?.shown ?? 1);
      if (own < 0.01) continue;
      const box = boxOf(element);
      if (box.bottom < -140 || box.top > screen + 140 || !box.width) continue;
      const size = box.height / 10;
      blocks.push({
        strength: own,
        height: box.height * 0.5 * own,
        parts,
        shapes: pieces.map((piece) => piece.map(([x, y]): Point => [box.left + x * size, box.top + y * size])),
      });
    }
    for (const picture of pictures.filter(near)) {
      const box = boxOf(picture.slot);
      if (!box.width) continue;
      const rest: Opening = { x: box.left, y: box.top, w: box.width, h: box.height, radius: picture.radius, open: 1, shown: 1 };
      const { x, y, w, h, radius, open, shown } = picture.opens ? openPicture(picture, picture.opens, rest, state) : rest;
      const own = strength * shown * (picture.shot?.shown ?? 1);
      if (open === 0 || own < 0.01 || y > screen + 140 || y + h < -140) continue;
      blocks.push({
        strength: own,
        height: Math.max(1, picture.height * (1 + picture.lift * 0.7) * open * own),
        shapes: [roundedBox(x + w / 2, y + h / 2, w, h, radius)],
      });
    }
    return blocks;
  }

  /** Moves a picture from the thing it comes out of to its own place on the page. */
  function openPicture({ face }: Picture, room: RoomId, rest: Opening, state: RoomState): Opening {
    const entrance = shots.find((shot) => shot.kind === "room" && shot.room === room);
    const start = (entrance?.to ?? 0) + screen * 0.08;
    const end = Math.max(start + screen * 0.35, rest.y + window.scrollY + Math.min(rest.h / 2, screen * 0.44) - screen / 2);
    const t = entrance && !entrance.long && !calm.matches ? clamp((scroll - start) / (end - start)) : 1;
    if (t >= 1) {
      dress(face, "");
      return rest;
    }
    if (t <= 0) {
      dress(face, "opacity:0;pointer-events:none");
      return { ...rest, open: 0 };
    }

    const from = opener(room, state);
    const z = from.z * (look?.up[ROOM_IDS.indexOf(room)] ?? 0);
    const [cx, cy] = lens.toScreen(onPlan(room, from.at), z);
    const scale = lens.scale(z);
    const e = smooth(t);
    const w = lerp(from.w * scale, rest.w, e);
    const h = lerp(from.h * scale, rest.h, e);
    const x = lerp(cx - (from.w * scale) / 2, rest.x, e);
    const y = lerp(cy - (from.h * scale) / 2, rest.y, e);
    const radius = lerp(from.round ? Math.min(w, h) / 2 : 0, rest.radius, e);
    const [sx, sy] = [w / rest.w, h / rest.h];
    const shown = clamp(t * 14);
    dress(
      face,
      `transform-origin:0 0;transform:translate(${x - rest.x}px,${y - rest.y}px) scale(${sx},${sy});` +
        `border-radius:${radius / sx}px / ${radius / sy}px;opacity:${shown}`,
    );
    return { x, y, w, h, radius, open: e, shown };
  }

  /* Controls that lie on top of things in the rooms */

  function placeSpots(state: RoomState) {
    for (const element of spots) {
      const [kind, id] = (element.dataset.spot ?? "").split("-");
      const found = spotAt(kind, id, state);
      if (element.hasAttribute("data-away") === Boolean(found)) changes.push(() => element.toggleAttribute("data-away", !found));
      if (!found) continue;
      const holder = element.offsetParent && boxOf(element.offsetParent);
      // A new size is work for the browser, so it changes only in steps.
      const [w, h] = [found.w, found.h].map((n) => Math.round(n / 4) * 4);
      const x = found.at[0] - (holder?.left ?? 0) - w / 2;
      const y = found.at[1] - (holder?.top ?? 0) - h / 2;
      dress(element, `width:${w}px;height:${h}px;transform:translate(${x.toFixed(2)}px,${y.toFixed(2)}px)`);
    }
  }

  function spotAt(kind: string, id: string, state: RoomState): { at: Point; w: number; h: number } | null {
    if (!look || jump?.flight) return null;
    const { up, scale } = look;
    const at = (room: RoomId, point: Point, z: number) => lens.toScreen(onPlan(room, point), z);

    if (kind === "letter") {
      if (Math.min(...up) < 0.95) return null;
      const { wall } = ROOMS[id as RoomId];
      const { middle, width: w, height: h } = boundsOf(id as RoomId, state);
      const s = lens.scale(wall);
      return { at: at(id as RoomId, middle, wall), w: w * s, h: h * s };
    }

    const ready = (room: RoomId) => up.every((n, i) => (ROOM_IDS[i] === room ? n > 0.9 : n < 0.5));
    const square = (point: Point) => ({ at: point, w: 48, h: 48 });
    switch (kind) {
      case "screen":
        return ready("C") ? { at: at("C", SCREEN.at, SCREEN.z), w: 56, h: 3.1 * lens.scale(SCREEN.z) } : null;
      case "lamp": {
        const { at: point, z } = HOME_LAMPS[Number(id)];
        return ready("H") ? square(at("H", point, z)) : null;
      }
      case "laptop":
        return ready("E")
          ? { at: at("E", laptopAt(Number(id)), LAPTOP_HEIGHT), w: Math.max(44, scale * 1.1), h: Math.max(44, scale * 0.8) }
          : null;
      case "bedside":
        return ready("N") ? square(at("N", NIGHT_LAMP, 1.15)) : null;
      case "ball": {
        const size = Math.max(52, BALL.radius * 2 * lens.scale(BALL.height));
        return ready("U") ? { at: at("U", trackAt(state.story), BALL.height), w: size, h: size } : null;
      }
      case "edge":
        return ready("L") ? square(at("L", plotHandles(state)[id as "top" | "right"], PLOT_WALL)) : null;
      default:
        return null;
    }
  }

  function reportPlace(position: number) {
    const here = shots.findLast(({ top }) => top <= position + screen * 0.4);
    setPlace(here?.room ?? null);
  }

  /** The bar at the top is dark on light ground and light on dark ground. */
  function colourBar(ground: Rgb, night: number) {
    const next = luminance(ground) * (1 - night * 0.6) > 0.24 ? "dark" : "light";
    if (next === bar) return;
    bar = next;
    changes.push(() => {
      root.dataset.bar = next;
    });
  }

  /** When text, a picture or a letter slides under the menu, the bar gets the colour of the ground. */
  function coverBar({ up }: Look, ground: Rgb, night: number, state: RoomState) {
    const menus = all(".site-header > :is(nav, button)").map(boxOf);
    const covers = (box: Area) =>
      menus.some((menu) => box.left < menu.right && box.right > menu.left && box.top < menu.bottom && box.bottom > menu.top);
    const letters = ROOM_IDS.map((id, i) => placed(id, up[i])).filter((room) => room.up > 0.1);
    const covered =
      [...seen].some((element) => {
        const { left, right, top, bottom } = boxOf(element);
        return covers({ left: left - SIDE, right: right + SIDE, top, bottom }) && element.checkVisibility({ opacityProperty: true });
      }) ||
      wallsOf(letters, state).some((wall, i) => covers(boxAround(wall.map((point) => lens.toScreen(point, ROOMS[letters[i].id].wall * letters[i].up)))));
    const [ink, away] = bar === "dark" ? [DARK_INK, WHITE] : [LIGHT_INK, BLACK];
    let behind = mix(ground, [8, 10, 26], night * 0.45);
    const weak = contrast(under(behind, [0.82, 0.84, 0.9]), ink) < 4.5;
    while (contrast(behind, ink) < 5) behind = mix(behind, away, 0.1);
    changes.push(() => root.toggleAttribute("data-covered", covered || weak));
    const colour = css(behind);
    if (colour === barGround) return;
    barGround = colour;
    changes.push(() => {
      document.querySelector<HTMLElement>(".site-header")?.style.setProperty("--bar-ground", colour);
      // Phones and Macs show this when the page is pulled past its end.
      root.style.backgroundColor = colour;
    });
  }

  /* Listening */

  function follow(x: number, y: number) {
    pointer = [x, y];
    lastSign = performance.now();
    window.clearTimeout(release);
  }
  const letGo = (after: number) => {
    window.clearTimeout(release);
    release = window.setTimeout(() => {
      pointer = null;
    }, after);
  };
  const move = (event: PointerEvent) => follow(event.clientX, event.clientY);
  const touch = (event: TouchEvent) => {
    const finger = event.touches[0];
    if (finger) follow(finger.clientX, finger.clientY);
  };
  const depart = () => {
    departure = performance.now();
  };
  /** A click on the empty ground makes everybody run. */
  const click = (event: MouseEvent) => {
    const target = event.target as Element | null;
    if (target?.closest("a[href]")) depart();
    if (!look || target?.closest(`a, button, img, [data-spot], ${TEXT}`)) return;
    const under = (z = 0) => lens.toWorld([event.clientX, event.clientY], z);
    if (!party?.click(under)) crowd.startle(under());
  };
  /** The keyboard also reaches things that don't show right now. The page goes to their place. */
  const focus = (event: FocusEvent) => {
    const target = event.target as Element;
    const shot = target.matches(":focus-visible") && shots.find(({ element }) => element.contains(target));
    if (!shot) return;
    requestAnimationFrame(() => {
      const to = Math.min(Math.max(window.scrollY, shot.from), shot.to);
      if (Math.abs(to - window.scrollY) > 1) window.scrollTo({ top: to, behavior: "instant" });
    });
  };
  const lift = () => letGo(1800);
  const leave = () => letGo(400);
  const wake = () => {
    lastSign = performance.now();
  };
  const watcher = new ResizeObserver(() => {
    stale = true;
  });

  const quiet = { passive: true };
  window.addEventListener("pointermove", move, quiet);
  window.addEventListener("pointerdown", move, quiet);
  window.addEventListener("touchmove", touch, quiet);
  window.addEventListener("touchend", lift, quiet);
  window.addEventListener("click", click);
  window.addEventListener("popstate", depart);
  window.addEventListener("keydown", wake, quiet);
  window.addEventListener("focusin", focus);
  root.addEventListener("pointerleave", leave);
  watcher.observe(document.body);
  document.fonts?.ready.then(() => {
    font = getComputedStyle(root).getPropertyValue("--font-inter") || font;
  });
  frame = requestAnimationFrame(tick);

  function stop() {
    cancelAnimationFrame(frame);
    wheel.stop();
    paintbox!.close();
    window.clearTimeout(release);
    watcher.disconnect();
    sight.disconnect();
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerdown", move);
    window.removeEventListener("touchmove", touch);
    window.removeEventListener("touchend", lift);
    window.removeEventListener("click", click);
    window.removeEventListener("popstate", depart);
    window.removeEventListener("keydown", wake);
    window.removeEventListener("focusin", focus);
    root.removeEventListener("pointerleave", leave);
    delete root.dataset.stage;
    delete root.dataset.flying;
    delete root.dataset.festival;
    delete root.dataset.dusk;
    root.style.backgroundColor = "";
  }

  return {
    refresh() {
      stale = true;
      pageChanged = true;
    },
    stop,
  };
}

/** Somewhere on the way from one look to another. */
function between(a: Look, b: Look, t: number): Look {
  const part = (key: "x" | "y" | "cx" | "cy" | "turn" | "lit" | "night" | "lampHeight") => lerp(a[key], b[key], t);
  return {
    x: part("x"),
    y: part("y"),
    cx: part("cx"),
    cy: part("cy"),
    turn: part("turn"),
    lit: part("lit"),
    night: part("night"),
    lampHeight: part("lampHeight"),
    scale: Math.exp(lerp(Math.log(a.scale), Math.log(b.scale), t)),
    ground: mix(a.ground, b.ground, t),
    up: a.up.map((up, i) => lerp(up, b.up[i], t)),
  };
}

/** In a flight the camera pulls back and the whole name comes up out of the ground. */
function blend(a: Look, b: Look, t: number, flight: number): Look {
  const look = between(a, b, smooth(t));
  // Up and down again, with a soft start and a soft landing.
  const bump = Math.sin(Math.PI * smooth(t)) * flight;
  // The colours are there a little earlier, before the text comes.
  const colour = smooth(t * 1.25);
  return {
    ...look,
    ground: mix(a.ground, b.ground, colour),
    night: lerp(a.night, b.night, colour),
    lampHeight: look.lampHeight + bump * 2,
    scale: look.scale * (1 - 0.4 * bump),
    up: a.up.map((from, i) => {
      const to = b.up[i];
      const own = lerp(from, to, to > from ? smooth(t * 1.7 - 0.12 * i) : smooth((t - 0.2) * 1.7));
      const passing = smooth(Math.sin(Math.PI * clamp((t - 0.1) * 1.75 - 0.05 * i)) * 1.1) * 0.9 * flight;
      return Math.max(own, passing);
    }),
  };
}

/** No room shows and the ground stays the same, so there is nothing to fly over. */
function sameView(a: Look, b: Look) {
  const flat = Math.max(...a.up, ...b.up) < 0.01;
  return flat && Math.hypot(...a.ground.map((channel, i) => channel - b.ground[i])) < 2;
}

function boxAround(shape: Shape): Area {
  const [xs, ys] = [shape.map(([x]) => x), shape.map(([, y]) => y)];
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
}

const towards = (a: Point, b: Point, t: number): Point =>
  distance(a, b) < 0.05 ? b : [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
