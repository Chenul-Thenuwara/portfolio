import type { FestivalId } from "@/data/festivals";
import { rgb, type Rgb } from "../rooms/colour";
import type { MotifName } from "./motifs";

export type Hat = "santa" | "party" | "witch" | "ghost" | "tall" | "flowers" | "ears" | "cap" | "felt" | "straw" | "bobble" | "beads" | "none";
export type Held = "sparkler" | "lantern" | "heart" | "flag" | "bouquet" | "mug" | "candle" | "gift";

/** Small things in the air. They fall from the sky or rise from the ground. */
interface Air {
  motifs: readonly MotifName[];
  colours: readonly Rgb[];
  way: "fall" | "rise";
  size: number;
  /** Steps in a second. */
  speed: number;
  /** How far the wind carries them to the side. */
  sway: number;
  count: number;
}

/** Things along the top of the walls. */
interface Trim {
  motif: MotifName;
  colours: readonly Rgb[];
  gap: number;
  size: number;
  /** They are lights. */
  lit?: boolean;
}

/** Things that lie on the ground. */
interface Litter {
  motif: MotifName;
  colours: readonly Rgb[];
  size: number;
  count: number;
  /** The lamp pushes them around. */
  loose?: boolean;
}

export interface Theme {
  /** The ground around the whole name. */
  ground?: Rgb;
  /** From 0 to 1: how dark it is around the whole name. */
  night?: number;
  /** The lamp hangs higher, so shadows are shorter. */
  noon?: boolean;
  coats?: readonly Rgb[];
  children?: number;
  shy?: boolean;
  backwards?: boolean;
  hats?: readonly Hat[];
  held?: readonly Held[];
  /** The light people carry in the dark. */
  torch?: Rgb;
  trim?: Trim;
  air?: Air;
  litter?: Litter;
  /** Flags on a string between the two rows of letters. */
  flags?: { motif: MotifName; colours: readonly Rgb[] };
  /** Fireworks go up by themselves. */
  sky?: boolean;
  /** Bats. */
  bats?: boolean;
  /** What flies up where somebody clicks. */
  burst: { motifs: readonly MotifName[]; colours: readonly Rgb[]; firework?: boolean };
}

const c = (...colours: string[]) => colours.map(rgb);

const RAINBOW = c("#e4353f", "#f5862b", "#f8cf33", "#2ea35a", "#2f69d2", "#7d3fa8");
const GOLD = c("#ffd76a", "#ffe9ad", "#f4b63f");

export const THEMES: Record<FestivalId, Theme> = {
  "new-year": {
    ground: rgb("#1c2350"),
    night: 0.8,
    coats: c("#1d2130", "#f3f4f7", "#c9a03c", "#7a5bb5", "#b9c3d9", "#a3264a"),
    hats: ["party", "party", "none"],
    held: ["sparkler"],
    torch: rgb("#ffe0a0"),
    trim: { motif: "dot", colours: GOLD, gap: 0.62, size: 0.1, lit: true },
    air: { motifs: ["strip", "square"], colours: c("#ffd76a", "#ff7d9c", "#7fd0ff", "#ffffff"), way: "fall", size: 0.1, speed: 0.8, sway: 0.7, count: 70 },
    sky: true,
    burst: { motifs: ["dot"], colours: c("#ffd76a", "#ff7d9c", "#8fd8ff", "#ffffff", "#c9a2ff"), firework: true },
  },
  "lunar-new-year": {
    ground: rgb("#f0d2bd"),
    coats: c("#c8202f", "#e0483a", "#d99a2b", "#a3172f", "#f2d9b0", "#2b3350"),
    held: ["lantern", "gift"],
    trim: { motif: "round", colours: c("#d8232f", "#d8232f", "#f0b23a"), gap: 1.3, size: 0.2 },
    air: { motifs: ["petal", "flower"], colours: c("#f7a8b8", "#ffd0d8", "#ef8fa5"), way: "fall", size: 0.11, speed: 0.6, sway: 0.9, count: 45 },
    burst: { motifs: ["strip", "square"], colours: c("#d8232f", "#f0b23a", "#ffdf8a") },
  },
  "mardi-gras": {
    ground: rgb("#dcd0ea"),
    coats: c("#6b2fa0", "#2e8b4f", "#e3b02c", "#8b4fc0", "#4fa86a", "#f3f4f7"),
    hats: ["beads", "none", "none"],
    trim: { motif: "dot", colours: c("#6b2fa0", "#2e8b4f", "#eab92f"), gap: 0.5, size: 0.13 },
    flags: { motif: "flag", colours: c("#6b2fa0", "#2e8b4f", "#eab92f") },
    air: { motifs: ["strip", "lozenge"], colours: c("#6b2fa0", "#2e8b4f", "#eab92f"), way: "fall", size: 0.1, speed: 1, sway: 0.7, count: 55 },
    burst: { motifs: ["round"], colours: c("#6b2fa0", "#2e8b4f", "#eab92f") },
  },
  "valentines-day": {
    ground: rgb("#f3d5d8"),
    coats: c("#d3375a", "#f3f4f7", "#e88aa2", "#8f2343", "#2b3350", "#f0b8c4"),
    held: ["heart"],
    trim: { motif: "heart", colours: c("#dc3354", "#f0839b", "#ffffff"), gap: 0.95, size: 0.17 },
    air: { motifs: ["heart"], colours: c("#dc3354", "#f0839b", "#f7b4c2"), way: "rise", size: 0.15, speed: 0.55, sway: 0.5, count: 26 },
    burst: { motifs: ["heart"], colours: c("#dc3354", "#f0839b", "#ff5d7d") },
  },
  "st-patricks-day": {
    ground: rgb("#cfe2c2"),
    coats: c("#2f7d45", "#1f5e36", "#58a05a", "#f3f4f7", "#c98d3a", "#8fbf7f"),
    hats: ["tall", "tall", "none"],
    trim: { motif: "clover", colours: c("#2f8a48", "#4aa55c"), gap: 0.95, size: 0.19 },
    litter: { motif: "clover", colours: c("#4f9a53", "#3e8747", "#6bb067"), size: 0.2, count: 230 },
    burst: { motifs: ["round"], colours: GOLD },
  },
  easter: {
    ground: rgb("#e4daf0"),
    coats: c("#f3c6d6", "#c5e3d2", "#f8e7a8", "#bcd7f2", "#d9c6ee", "#f3f4f7"),
    hats: ["ears", "ears", "none"],
    trim: { motif: "egg", colours: c("#f4a9c0", "#a6dcc0", "#f7db7d", "#a9cdf4", "#c9aee8"), gap: 0.95, size: 0.19 },
    litter: { motif: "daisy", colours: c("#ffffff", "#fbe9a9", "#f8d3e0"), size: 0.13, count: 110 },
    burst: { motifs: ["petal", "dot"], colours: c("#f4a9c0", "#a6dcc0", "#f7db7d", "#a9cdf4") },
  },
  "april-fools": {
    shy: true,
    backwards: true,
    burst: { motifs: ["star", "round", "square"], colours: c("#e4353f", "#f8cf33", "#2f69d2", "#2ea35a") },
  },
  "earth-day": {
    ground: rgb("#d3dfc6"),
    coats: c("#4f8f5a", "#7fae62", "#5c86b0", "#c7a467", "#f3f4f7", "#89684a"),
    hats: ["flowers", "straw", "none", "none"],
    trim: { motif: "leaf", colours: c("#3f8a4a", "#62a856", "#86bf62"), gap: 0.55, size: 0.2 },
    burst: { motifs: ["leaf", "petal"], colours: c("#3f8a4a", "#86bf62", "#f2cf4a") },
  },
  "cinco-de-mayo": {
    ground: rgb("#f4e0bb"),
    coats: c("#d3373b", "#2f8f5b", "#e9b23c", "#d9488b", "#2a8fa8", "#f3f4f7"),
    hats: ["flowers", "none", "none"],
    trim: { motif: "flower", colours: c("#e0457f", "#f39a2e", "#2f9e8f", "#d3373b"), gap: 0.9, size: 0.2 },
    flags: { motif: "paper", colours: c("#e0457f", "#2f9e8f", "#f39a2e", "#7a4bb0", "#3aa655") },
    air: { motifs: ["strip"], colours: c("#e0457f", "#2f9e8f", "#f39a2e", "#7a4bb0"), way: "fall", size: 0.09, speed: 0.9, sway: 0.7, count: 35 },
    burst: { motifs: ["strip", "square"], colours: c("#e0457f", "#2f9e8f", "#f39a2e", "#7a4bb0", "#ffffff") },
  },
  "mothers-day": {
    ground: rgb("#f3dfda"),
    coats: c("#c96a86", "#f3f4f7", "#7fa08a", "#e6a58c", "#8a78b8", "#2b3350"),
    held: ["bouquet", "bouquet", "gift"],
    children: 0.35,
    trim: { motif: "flower", colours: c("#e77a98", "#f7b7c6", "#ffffff", "#f2c14e"), gap: 0.7, size: 0.2 },
    air: { motifs: ["petal"], colours: c("#f3a7b8", "#fbd3da", "#ffffff"), way: "fall", size: 0.11, speed: 0.5, sway: 0.9, count: 36 },
    burst: { motifs: ["petal", "flower"], colours: c("#e77a98", "#f7b7c6", "#f2c14e") },
  },
  // Kept quiet on purpose: the site as it always is, with a thin line of colour along the letters.
  pride: {
    trim: { motif: "dot", colours: RAINBOW, gap: 1.5, size: 0.075 },
    burst: { motifs: ["dot"], colours: RAINBOW },
  },
  "fathers-day": {
    ground: rgb("#cfe0ea"),
    coats: c("#3d63c9", "#d3673b", "#2f7d6b", "#5b6b8c", "#e9b23c", "#f3f4f7"),
    children: 0.45,
    hats: ["cap", "none"],
    air: { motifs: ["round"], colours: c("#ffffff"), way: "fall", size: 0.06, speed: 0.4, sway: 2, count: 14 },
    burst: { motifs: ["lozenge", "strip"], colours: c("#e4574a", "#3d74c9", "#f2bd3d", "#2f9a7f") },
  },
  solstice: {
    ground: rgb("#f3e6b4"),
    noon: true,
    coats: c("#f3f4f7", "#f2b84b", "#6db3c9", "#e98a5c", "#8fbf8a", "#d7647a"),
    hats: ["straw", "straw", "none"],
    trim: { motif: "daisy", colours: c("#f7c12f", "#ffd95e"), gap: 1, size: 0.2 },
    burst: { motifs: ["petal"], colours: c("#f7c12f", "#ffd95e", "#f39a2e") },
  },
  "fourth-of-july": {
    ground: rgb("#17204a"),
    night: 0.8,
    coats: c("#c8313c", "#f3f4f7", "#2f55b5", "#d9dfee", "#24396e"),
    hats: ["cap", "none"],
    held: ["sparkler", "flag"],
    torch: rgb("#ffe6c0"),
    trim: { motif: "star", colours: c("#ff5a62", "#ffffff", "#6f9bff"), gap: 0.85, size: 0.18, lit: true },
    sky: true,
    burst: { motifs: ["star"], colours: c("#ff5a62", "#ffffff", "#6f9bff"), firework: true },
  },
  oktoberfest: {
    ground: rgb("#dbe5f0"),
    coats: c("#f3f4f7", "#4a7a4e", "#8a5a33", "#5d94cf", "#b5473c", "#6b7f58"),
    hats: ["felt", "felt", "none"],
    held: ["mug"],
    trim: { motif: "lozenge", colours: c("#4a8fd4", "#ffffff"), gap: 0.55, size: 0.17 },
    flags: { motif: "lozenge", colours: c("#4a8fd4", "#ffffff") },
    burst: { motifs: ["dot", "lozenge"], colours: c("#f0b02c", "#ffffff", "#4a8fd4") },
  },
  diwali: {
    ground: rgb("#2a1748"),
    night: 0.85,
    coats: c("#e23d6d", "#f29a2e", "#1f9e9a", "#8d3fb0", "#e8c23a", "#d8472f"),
    held: ["sparkler", "candle"],
    trim: { motif: "flame", colours: c("#ffc04a", "#ffdb7a"), gap: 1.1, size: 0.15, lit: true },
    sky: true,
    burst: { motifs: ["dot"], colours: c("#ffd76a", "#ff9ad0", "#ffb04a"), firework: true },
  },
  halloween: {
    ground: rgb("#221836"),
    night: 0.85,
    coats: c("#2a2438", "#4b2f6b", "#d9661a", "#3c3a48", "#5c7a3a"),
    hats: ["witch", "ghost", "witch", "none"],
    torch: rgb("#ffa04a"),
    trim: { motif: "dot", colours: c("#ff8a2b", "#a765e0"), gap: 0.62, size: 0.11, lit: true },
    bats: true,
    burst: { motifs: ["bat"], colours: c("#5a4680", "#74589e", "#3f3060") },
  },
  "day-of-the-dead": {
    ground: rgb("#36194a"),
    night: 0.65,
    coats: c("#e0457f", "#f39a2e", "#2f9e8f", "#7a4bb0", "#f3f4f7", "#1d2130"),
    hats: ["flowers", "flowers", "none"],
    held: ["candle"],
    trim: { motif: "daisy", colours: c("#ff9d1f", "#ffb93f", "#f27a1a"), gap: 0.6, size: 0.2 },
    flags: { motif: "paper", colours: c("#e0457f", "#f39a2e", "#2fb0a0", "#a06ad8") },
    litter: { motif: "petal", colours: c("#ff9d1f", "#ffb93f", "#f27a1a"), size: 0.13, count: 220, loose: true },
    burst: { motifs: ["petal", "daisy"], colours: c("#ff9d1f", "#ffb93f", "#f27a1a") },
  },
  "guy-fawkes": {
    ground: rgb("#1c1d33"),
    night: 0.9,
    coats: c("#7a3b2e", "#3c4663", "#2f5d50", "#8a6a3a", "#5b3f66"),
    hats: ["bobble", "bobble", "none"],
    held: ["sparkler"],
    sky: true,
    burst: { motifs: ["dot"], colours: c("#ff8a3a", "#7fe08a", "#ffd76a", "#ff6a8a"), firework: true },
  },
  thanksgiving: {
    ground: rgb("#ecdcc0"),
    coats: c("#a8452a", "#c97a2e", "#6b4527", "#7f8a4a", "#8f2f3a", "#e6d3ae"),
    trim: { motif: "leaf", colours: c("#c8531f", "#e08a2a", "#a33a22", "#d9a92f"), gap: 0.5, size: 0.21 },
    litter: { motif: "leaf", colours: c("#c8531f", "#e08a2a", "#a33a22", "#d9a92f", "#8f6a35"), size: 0.24, count: 300, loose: true },
    air: { motifs: ["leaf"], colours: c("#c8531f", "#e08a2a", "#d9a92f"), way: "fall", size: 0.2, speed: 0.6, sway: 1.1, count: 22 },
    burst: { motifs: ["leaf"], colours: c("#c8531f", "#e08a2a", "#a33a22", "#d9a92f") },
  },
  hanukkah: {
    ground: rgb("#182a58"),
    night: 0.75,
    coats: c("#3d63c9", "#dfe5f2", "#24396e", "#8fa9e0", "#c9b26a"),
    held: ["candle"],
    trim: { motif: "dot", colours: c("#7fb0ff", "#ffffff", "#dfe8ff"), gap: 0.62, size: 0.1, lit: true },
    air: { motifs: ["spark"], colours: c("#ffe2a0", "#cfe0ff"), way: "rise", size: 0.13, speed: 0.35, sway: 0.4, count: 30 },
    burst: { motifs: ["spark", "round"], colours: c("#ffd76a", "#cfe0ff", "#ffffff") },
  },
  christmas: {
    ground: rgb("#c1d1e3"),
    coats: c("#c8202f", "#2f6b4a", "#f3f4f7", "#8f1f2c", "#3d5a8a", "#c9a467"),
    hats: ["santa", "santa", "bobble", "none"],
    held: ["gift"],
    trim: { motif: "dot", colours: c("#ff4b4b", "#3fc46a", "#ffd24a", "#4f9bff"), gap: 0.6, size: 0.12, lit: true },
    litter: { motif: "round", colours: c("#eef4fb", "#f8fbff"), size: 0.34, count: 90 },
    air: { motifs: ["round", "round", "flake"], colours: c("#ffffff"), way: "fall", size: 0.1, speed: 0.9, sway: 0.6, count: 130 },
    burst: { motifs: ["round", "flake"], colours: c("#ffffff", "#e6f0fb") },
  },
};
