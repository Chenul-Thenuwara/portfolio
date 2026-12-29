import { TURN } from "./geometry";
import { perches, STORY_DOTS, trackAt, type RoomId } from "./letters";
import type { Box } from "./paint";
import { yearAt, type RoomState } from "./state";

/** The part of each room that gets painted: as far as its walls can go. */
export const FLOORS: Record<RoomId, Box> = {
  C: [-5.1, -5.1, 5.1, 5.1],
  H: [-3.7, -5.1, 3.7, 5.1],
  E: [-3.4, -5.1, 3.4, 5.1],
  N: [-3.8, -5.1, 3.8, 5.1],
  U: [-3.7, -5.1, 3.7, 5.1],
  L: [-3.1, -5.7, 4.1, 5.1],
};

/** The year for the ball. It is painted in the gap of the U, where no floor is. */
export const YEAR = { box: [-1, -2.2, 1, -1.4] as Box, size: 0.53 };

/**
 * What lies flat on each floor. The canvas is already moved and scaled, so
 * everything here is in floor plan steps with the middle of the room at 0, 0.
 */
export function paintFloor(g: CanvasRenderingContext2D, room: RoomId, state: RoomState, font: string) {
  switch (room) {
    case "C":
      return cinema(g);
    case "H":
      return home(g);
    case "E":
      return office(g);
    case "N":
      return bedroom(g, font);
    case "U":
      return track(g, state, font);
    case "L":
      return plot(g, state, font);
  }
}

function lines(g: CanvasRenderingContext2D, colour: string, width: number, draw: () => void) {
  g.strokeStyle = colour;
  g.lineWidth = width;
  g.beginPath();
  draw();
  g.stroke();
}

function rug(g: CanvasRenderingContext2D, x: number, y: number, w: number, d: number, colour: string, edge: string) {
  const sheet = (fill: string, by: number, radius: number) => {
    g.fillStyle = fill;
    g.beginPath();
    g.roundRect(x - w / 2 + by, y - d / 2 + by, w - 2 * by, d - 2 * by, radius);
    g.fill();
  };
  sheet(edge, 0, 0.18);
  sheet(colour, 0.09, 0.1);
}

function cinema(g: CanvasRenderingContext2D) {
  for (const radius of [3.32, 4.02]) {
    lines(g, "rgba(0,0,0,.2)", 0.07, () => g.arc(0, 0, radius, 0, TURN));
    lines(g, "rgba(255,255,255,.08)", 0.05, () => g.arc(0, 0, radius - 0.06, 0, TURN));
  }
  g.fillStyle = "#b8324b";
  g.fillRect(-4.7, -0.24, 2.1, 0.48);
  g.fillStyle = "#ffd9a0";
  for (const x of [-4.5, -4.02, -3.67, -3.32, -2.97]) {
    g.fillRect(x, -0.24, 0.05, 0.09);
    g.fillRect(x, 0.15, 0.05, 0.09);
  }
}

function home(g: CanvasRenderingContext2D) {
  const board = 0.42;
  lines(g, "rgba(120,66,14,.3)", 0.03, () => {
    for (let x = -3.6, i = 0; x < 3.7; x += board, i++) {
      g.moveTo(x, -5);
      g.lineTo(x, 5);
      for (let y = -5 + ((i * 1.7) % 2.6); y < 5; y += 2.6) {
        g.moveTo(x, y);
        g.lineTo(x + board, y);
      }
    }
  });

  const tile = 0.49;
  g.fillStyle = "#f4ecdf";
  g.fillRect(-3.6, 1.05, 2.6, 4);
  g.fillStyle = "#cbd8cd";
  for (let row = 0; row < 8; row++) {
    for (let column = row % 2; column < 5; column += 2) {
      g.fillRect(-3.45 + column * tile, 1.05 + row * tile, tile, tile);
    }
  }

  rug(g, -2.3, -2.5, 1.7, 0.9, "#c7d6c9", "#9fbda9");
  rug(g, 2.12, -3.4, 1.3, 1.9, "#f6d8cc", "#f3b5a1");
}

function office(g: CanvasRenderingContext2D) {
  lines(g, "rgba(255,255,255,.09)", 0.03, () => {
    for (let i = -5; i <= 5; i += 0.8) {
      g.moveTo(-4, i);
      g.lineTo(4, i);
      g.moveTo(i, -5);
      g.lineTo(i, 5);
    }
  });
}

function bedroom(g: CanvasRenderingContext2D, font: string) {
  g.fillStyle = "#2c3673";
  g.beginPath();
  g.ellipse(2.48, -1.35, 0.72, 1.25, 0, 0, TURN);
  g.fill();
  lines(g, "#4a57a8", 0.08, () => g.ellipse(2.48, -1.35, 0.55, 1.02, 0, 0, TURN));

  const now = new Date();
  const time = [now.getHours(), now.getMinutes()].map((n) => String(n).padStart(2, "0")).join(":");
  g.save();
  g.translate(-2.68, 0);
  g.rotate(-Math.PI / 2);
  g.fillStyle = "#ff5a4e";
  text(g, time, 0, 0.06, 1.8, font);
  g.restore();
}

function track(g: CanvasRenderingContext2D, { story }: RoomState, font: string) {
  g.lineCap = "round";
  lines(g, "rgba(255,246,216,.55)", 1.02, () => {
    for (let i = 0; i <= 60; i++) g.lineTo(...trackAt(i / 60));
  });
  g.lineCap = "butt";
  for (let i = 0; i < STORY_DOTS; i++) {
    const at = i / (STORY_DOTS - 1);
    g.fillStyle = at <= story ? "#c4202f" : "#d99a10";
    g.beginPath();
    g.arc(...trackAt(at), 0.25, 0, TURN);
    g.fill();
  }
  const [left, top, right, bottom] = YEAR.box;
  g.fillStyle = "#ffffff";
  text(g, String(yearAt(story)), (left + right) / 2, (top + bottom) / 2, YEAR.size, font);
}

function plot(g: CanvasRenderingContext2D, state: RoomState, font: string) {
  g.fillStyle = "rgba(255,255,255,.07)";
  for (let y = -6; y < 5; y += 1.4) g.fillRect(-3.2, y, 8, 0.7);

  const { top } = state.plot;
  const y = Math.min(Math.max(top + 3, 0.15), 2.9);
  g.fillStyle = "#ffffff";
  text(g, perches(state).toFixed(1), -1.7, y, 1.02, font);
  text(g, "perches", -1.7, y + 0.78, 0.48, font);
}

/** Canvas text is unreliable below 10 px, so it is set large and scaled down. */
function text(g: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, font: string) {
  g.save();
  g.translate(x, y);
  g.scale(size / 100, size / 100);
  g.font = `700 100px ${font}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(value, 0, 0);
  g.restore();
}
