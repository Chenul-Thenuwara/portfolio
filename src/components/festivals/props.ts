import { box, disc, type Point } from "../rooms/geometry";
import { group, solid } from "../rooms/letters";

/** Things that stand on the ground, around their own middle. */

const o: Point = [0, 0];

export const pumpkin = (size = 1) =>
  group(
    o,
    solid(disc(0, 0, 0.42 * size), 0.34 * size, "#d9661a", "#a8450c"),
    solid(disc(0, 0, 0.32 * size), 0.44 * size, "#f0822a", "#c95a14"),
    solid(box(0.02, 0, 0.1 * size, 0.1 * size), 0.6 * size, "#5d7a35", "#3e5522"),
  );

/** An egg that lies on its side, with a band around it. */
export const egg = (colour: string, band: string) => {
  const part = (from: number, to: number, size: number) => {
    const edge = (y: number) => size * 0.76 * Math.sqrt(Math.max(0, 1 - y * y)) * (1 + 0.12 * y);
    const ys = Array.from({ length: 13 }, (_, i) => from + ((to - from) * i) / 12);
    return [...ys.map((y): Point => [edge(y) + 0.001, y * size]), ...ys.reverse().map((y): Point => [-edge(y) - 0.001, y * size])];
  };
  return group(o, solid(part(-1, 1, 0.42), 0.26, colour, colour), solid(part(-0.32, 0.12, 0.42), 0.27, band, band), solid(part(0.36, 0.54, 0.42), 0.27, band, band));
};

export const gift = (paper: string, ribbon: string, size = 1) =>
  group(
    o,
    solid(box(0, 0, 0.62 * size, 0.62 * size), 0.46 * size, paper, paper),
    solid(box(0, 0, 0.14 * size, 0.63 * size), 0.48 * size, ribbon, ribbon),
    solid(box(0, 0, 0.63 * size, 0.14 * size), 0.49 * size, ribbon, ribbon),
  );

export const candle = (height = 0.5, wax = "#fbf1de") => group(o, solid(disc(0, 0, 0.17), 0.05, "#a8713a", "#7c4e22"), solid(disc(0, 0, 0.1, 14), height, wax, "#d9c7a6"));

/** A small clay lamp with oil in it. */
export const clayLamp = () => group(o, solid(disc(0, 0, 0.24), 0.13, "#b7562c", "#8a3b1b"), solid(disc(0, 0, 0.16), 0.14, "#f0b64a", "#f0b64a"));

export const logs = () =>
  [0, 1, 2, 3, 4, 5].flatMap((i) => {
    const angle = (i / 6) * Math.PI;
    return group([0, i * 0.001], solid(box(0, 0, 2.3, 0.26, angle), 0.22 + i * 0.09, i % 2 ? "#8a5a33" : "#75492a", "#4d2e18"));
  });

export const tree = () =>
  group(
    o,
    ...[1.75, 1.42, 1.1, 0.78, 0.46].map((radius, i) =>
      solid(disc(0, 0, radius), 0.45 + i * 0.4, ["#1f5a3c", "#256847", "#2c7751", "#34875d", "#3f986b"][i], ["#123c27", "#174a31", "#1c563a", "#226344", "#2a714f"][i], {
        base: i ? 0.25 + i * 0.33 : 0.12,
      }),
    ),
  );

export const candlestick = (reach: number) =>
  group(
    o,
    solid(box(0, 0, reach * 2 + 0.7, 0.44), 0.22, "#c9d3e6", "#8f9dbd"),
    ...Array.from({ length: 9 }, (_, i) => {
      const helper = i === 4;
      return solid(disc((i - 4) * (reach / 4), 0, 0.12, 16), helper ? 1.25 : 0.85, "#f4f6fb", "#b8c4de");
    }),
  );

export const table = () => [
  ...group(o, solid(box(0, 0, 2.7, 0.8), 0.6, "#c98d4e", "#8f5d2b")),
  ...[-0.85, 0.85].flatMap((y) => group([0, y], solid(box(0, y, 2.6, 0.32), 0.34, "#b67b3f", "#7c4f24"))),
  ...[-0.9, -0.2, 0.75].flatMap((x, i) => group([x, 0.001], solid(disc(x, i % 2 ? 0.18 : -0.14, 0.13, 16), 0.82, "#fff7e4", "#f0b02c", { base: 0.6 }))),
];

export const vase = () => group(o, solid(disc(0, 0, 0.5), 0.5, "#4f7fb8", "#33598a"), solid(disc(0, 0, 0.38), 0.51, "#22395c", "#22395c"));

export const stump = () => group(o, solid(disc(0, 0, 0.58), 0.5, "#c99a5e", "#6e4726"), solid(disc(0, 0, 0.4), 0.51, "#dcb277", "#dcb277"), solid(disc(0, 0, 0.2), 0.52, "#c99a5e", "#c99a5e"));

/** Three steps with cloth on them. */
export const altar = () =>
  group(
    o,
    solid(box(0, 0.1, 2.1, 1.3), 0.35, "#8d3fb0", "#5c2478"),
    solid(box(0, -0.1, 1.8, 0.85), 0.75, "#e0457f", "#a32858"),
    solid(box(0, -0.3, 1.5, 0.42), 1.15, "#f39a2e", "#b86a14"),
  );
