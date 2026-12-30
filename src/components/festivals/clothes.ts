import { rgb, type Rgb } from "../rooms/colour";
import { beside, HEAD, LEAN, SHOULDERS, type Lens, type Walker } from "../rooms/engine";
import { TURN, type Point } from "../rooms/geometry";
import type { Mesh } from "../rooms/paint";
import { line, put, type MotifName } from "./motifs";
import type { Hat, Held } from "./themes";

type Paint = (colour: Rgb) => Rgb;

const [WHITE, RED, GOLD, BROWN] = ["#ffffff", "#cf2230", "#f0b83a", "#7a4d2a"].map(rgb);
const HATS: Record<Exclude<Hat, "none">, readonly Rgb[]> = {
  santa: [RED, WHITE],
  party: ["#e0457f", "#3d8fe0", "#f0b83a", "#7a5bd0"].map(rgb),
  witch: ["#241a36", "#7d45b8"].map(rgb),
  ghost: ["#f4f5fa", "#20212c"].map(rgb),
  tall: ["#1f6b3a", "#17522c", "#f0b83a"].map(rgb),
  flowers: ["#e0457f", "#f39a2e", "#ffffff", "#d3373b", "#f3c93a"].map(rgb),
  ears: ["#ffffff", "#f3a9bd"].map(rgb),
  cap: ["#2b4c9a", "#c8313c", "#33475b"].map(rgb),
  felt: ["#4d6340", "#6b5138", "#f3f4f7"].map(rgb),
  straw: ["#eed08a", "#dcb965", "#c8503c"].map(rgb),
  bobble: ["#c8313c", "#3d63c9", "#e9b23c", "#2f7d5b"].map(rgb),
  beads: ["#7a35b8", "#2e9a55", "#eab92f"].map(rgb),
};

/** A tool that draws at a place next to somebody, so far ahead of them, to their right, and up. */
const brush = (mesh: Mesh, lens: Lens, walker: Walker, paint: Paint) => {
  const { person, up } = walker;
  const lean = LEAN * person.size * up;
  const angle = Math.atan2(walker.ahead[1], walker.ahead[0]);
  return (motif: MotifName, ahead: number, right: number, z: number, size: number, colour: Rgb, turn = 0, thin = 1) =>
    put(mesh, lens, motif, beside(walker, ahead, right), z * lean, size * person.size * up, angle + turn, paint(colour), {}, thin);
};

/** What somebody has on their head, seen from above. */
export function addHat(mesh: Mesh, lens: Lens, walker: Walker, paint: Paint, hat: Hat) {
  if (hat === "none") return;
  const draw = brush(mesh, lens, walker, paint);
  const colours = HATS[hat];
  const own = colours[Math.floor(walker.person.luck * 97) % colours.length];
  const top = HEAD + 0.12;
  switch (hat) {
    case "santa":
      draw("round", 0.02, 0, HEAD, 0.2, WHITE);
      draw("round", 0.02, 0, top, 0.15, RED);
      draw("flag", -0.17, 0.04, top, 0.14, RED, Math.PI / 2);
      draw("dot", -0.32, 0.07, top, 0.075, WHITE);
      break;
    case "party":
      draw("round", 0.02, 0, HEAD, 0.16, own);
      draw("round", 0.02, 0, HEAD + 0.25, 0.09, colours[(colours.indexOf(own) + 1) % colours.length]);
      draw("spark", 0.02, 0, HEAD + 0.5, 0.09, WHITE);
      break;
    case "witch":
      draw("round", 0.02, 0, HEAD, 0.31, colours[0]);
      draw("round", 0.0, 0, top, 0.17, colours[1]);
      draw("round", -0.02, 0, top + 0.1, 0.14, [44, 32, 64]);
      draw("flag", -0.14, 0.03, top + 0.2, 0.1, [44, 32, 64], Math.PI / 2);
      break;
    case "ghost":
      draw("gourd", 0, 0, SHOULDERS, 0.36, [214, 217, 230]);
      draw("round", 0.03, 0, HEAD, 0.23, colours[0]);
      draw("dot", 0.15, -0.075, HEAD + 0.05, 0.04, colours[1]);
      draw("dot", 0.15, 0.075, HEAD + 0.05, 0.04, colours[1]);
      break;
    case "tall":
      draw("round", 0.02, 0, HEAD, 0.25, colours[1]);
      draw("round", 0.02, 0, top, 0.17, colours[2]);
      draw("round", 0.02, 0, HEAD + 0.45, 0.16, colours[0]);
      break;
    case "flowers":
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TURN;
        draw("flower", 0.02 + Math.cos(a) * 0.14, Math.sin(a) * 0.14, top, 0.075, colours[(i + Math.floor(walker.person.luck * 50)) % colours.length], a);
      }
      break;
    case "ears":
      for (const side of [-0.07, 0.07]) {
        draw("egg", -0.13, side * 1.2, top, 0.19, WHITE, Math.PI / 2 + side * 3, 0.5);
        draw("egg", -0.13, side * 1.2, top + 0.02, 0.13, colours[1], Math.PI / 2 + side * 3, 0.4);
      }
      break;
    case "cap":
      draw("egg", 0.15, 0, HEAD, 0.15, own, 0, 0.8);
      draw("round", 0.0, 0, top, 0.165, own);
      draw("dot", 0.0, 0, top + 0.03, 0.03, WHITE);
      break;
    case "felt":
      draw("round", 0.02, 0, HEAD, 0.24, colours[Math.floor(walker.person.luck * 97) % 2]);
      draw("round", 0.0, 0, top, 0.15, colours[1]);
      draw("leaf", -0.1, 0.15, top + 0.05, 0.13, WHITE, -0.6);
      break;
    case "straw":
      draw("round", 0.02, 0, HEAD, 0.32, colours[1]);
      draw("round", 0.02, 0, HEAD + 0.02, 0.28, colours[0]);
      draw("round", 0.02, 0, top, 0.17, colours[2]);
      draw("round", 0.02, 0, top + 0.03, 0.145, colours[0]);
      break;
    case "bobble":
      draw("round", 0.02, 0, HEAD, 0.175, own);
      draw("round", 0.02, 0, top, 0.12, colours[(colours.indexOf(own) + 1) % colours.length]);
      draw("dot", 0.0, 0, top + 0.1, 0.075, WHITE);
      break;
    case "beads":
      addBeads(mesh, lens, walker, paint, 1);
  }
}

/** Up to three strings of beads around the neck. */
export function addBeads(mesh: Mesh, lens: Lens, walker: Walker, paint: Paint, strings: number) {
  const draw = brush(mesh, lens, walker, paint);
  for (let ring = 0; ring < strings; ring++) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TURN;
      draw("dot", 0.04 + Math.cos(a) * (0.17 + ring * 0.05), Math.sin(a) * (0.2 + ring * 0.05), SHOULDERS + 0.03, 0.034, HATS.beads[(i + ring) % 3]);
    }
  }
}

/** What somebody carries in their right hand. Lights, balloons and kites come later, because they are in the air. */
export function addHeld(mesh: Mesh, lens: Lens, walker: Walker, paint: Paint, held: Held, time: number) {
  const draw = brush(mesh, lens, walker, paint);
  const own = Math.floor(walker.person.luck * 89);
  const z = SHOULDERS;
  switch (held) {
    case "sparkler":
      line(mesh, lens, beside(walker, 0.2, 0.25), 0.4, beside(walker, 0.5, 0.25), 0.4, 0.03, paint(BROWN));
      break;
    case "lantern":
      line(mesh, lens, beside(walker, 0.15, 0.25), 0.4, beside(walker, 0.55, 0.25), 0.4, 0.03, paint(BROWN));
      draw("round", 0.58, 0.25, z, 0.15, [226, 48, 44]);
      draw("round", 0.58, 0.25, z + 0.1, 0.075, [255, 206, 96]);
      break;
    case "heart":
      draw("heart", 0.36, 0.1, z, 0.17, own % 2 ? RED : [240, 110, 142], Math.PI / 2);
      break;
    case "flag":
      line(mesh, lens, beside(walker, 0.1, 0.27), 0.4, beside(walker, 0.6, 0.27), 0.4, 0.03, paint(BROWN));
      for (let i = 0; i < 4; i++) draw("strip", 0.34 + i * 0.062, 0.42, z + 0.1, 0.13, i % 2 ? WHITE : RED, Math.PI / 2, 1);
      draw("square", 0.53, 0.35, z + 0.12, 0.06, [47, 85, 181]);
      break;
    case "bouquet":
      draw("leaf", 0.36, 0.06, z, 0.16, [74, 138, 84], Math.PI / 2);
      for (const [a, r, i] of [[0.36, -0.03, 0], [0.45, 0.06, 1], [0.34, 0.14, 2]]) draw("flower", a, r, z + 0.05, 0.095, HATS.flowers[(own + i) % 5], i);
      break;
    case "mug":
      draw("round", 0.34, 0.24, z, 0.105, GOLD);
      draw("round", 0.34, 0.24, z + 0.05, 0.075 + Math.sin(time * 3 + own) * 0.004, [255, 250, 236]);
      break;
    case "candle":
      draw("dot", 0.36, 0.12, z, 0.06, [251, 241, 222]);
      break;
    case "gift":
      draw("square", 0.36, 0.04, z, 0.13, [RED, GOLD, [47, 125, 91] as Rgb][own % 3]);
      draw("strip", 0.36, 0.04, z + 0.02, 0.13, WHITE, 0, 1);
      break;
  }
}

/** Where a light, a balloon or a kite is held. */
export const handOf = (walker: Walker): Point => beside(walker, 0.46, 0.22);
