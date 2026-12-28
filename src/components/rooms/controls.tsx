"use client";

import { useEffect, type KeyboardEvent, type PointerEvent } from "react";
import { clamp, distance } from "./geometry";
import { BALL, FILMS, HOME_LAMPS, perches, PLOT_WALL, squareMetres, trackAt, type RoomId } from "./letters";
import { pointIn } from "./stage";
import { changeRooms, FIRST_YEAR, getRoomState, LAST_YEAR, PLOT_LIMITS, usePlace, useRoomState, yearAt } from "./state";

/** The buttons and handles that lie on top of the things in a room. */
export function RoomControls({ room }: { room: RoomId }) {
  switch (room) {
    case "C":
      return <CinemaScreen />;
    case "H":
      return <HomeLamps />;
    case "E":
      return <Laptops />;
    case "N":
      return <BedsideLamp />;
    case "U":
      return <Ball />;
    case "L":
      return <PlotEdges />;
  }
}

/** What the room says back when you change something. */
export function RoomAnswer({ room }: { room: RoomId }) {
  const state = useRoomState();
  switch (room) {
    case "E":
      return (
        <p className="room-answer" aria-live="polite">
          {state.broken.length ? `${state.broken.length} to fix` : "All fixed. That never lasts."}
        </p>
      );
    case "U":
      return <p className="room-answer">{storyAt(yearAt(state.story))}</p>;
    case "L":
      return (
        <p className="room-answer">
          {perches(state).toFixed(1)} perches, or {Math.round(squareMetres(state))} m²
        </p>
      );
    default:
      return null;
  }
}

function CinemaScreen() {
  const { film } = useRoomState();
  return (
    <button
      type="button"
      className="spot"
      data-spot="screen"
      aria-label="Play the next film"
      onClick={() => changeRooms({ film: (film + 1) % FILMS.length })}
    />
  );
}

function HomeLamps() {
  const { lamps } = useRoomState();
  return HOME_LAMPS.map(({ name }, i) => (
    <button
      key={name}
      type="button"
      className="spot spot-dot"
      data-spot={`lamp-${i}`}
      aria-label={name}
      aria-pressed={lamps[i]}
      onClick={() => changeRooms({ lamps: lamps.map((on, other) => (other === i ? !on : on)) })}
    />
  ));
}

const DESK_COUNT = 10;

/** While somebody is in the office, a new laptop breaks every few seconds. */
function Laptops() {
  const { broken } = useRoomState();
  const here = usePlace() === "E";

  useEffect(() => {
    if (!here) return;
    const timer = window.setInterval(() => {
      const now = getRoomState().broken;
      if (now.length >= 3) return;
      const fine = Array.from({ length: DESK_COUNT }, (_, desk) => desk).filter((desk) => !now.includes(desk));
      changeRooms({ broken: [...now, fine[Math.floor(Math.random() * fine.length)]] });
    }, 9000);
    return () => window.clearInterval(timer);
  }, [here]);

  return broken.map((desk) => (
    <button
      key={desk}
      type="button"
      className="spot"
      data-spot={`laptop-${desk}`}
      aria-label={`Fix the laptop on desk ${desk + 1}`}
      onClick={({ currentTarget: { nextElementSibling, previousElementSibling } }) => {
        // This button is about to go, so the keyboard moves on to the next red laptop.
        const other = [nextElementSibling, previousElementSibling].find((element) => element?.matches("[data-spot^=laptop]"));
        (other as HTMLElement | undefined)?.focus({ preventScroll: true });
        changeRooms({ broken: broken.filter((other) => other !== desk) });
      }}
    />
  ));
}

function BedsideLamp() {
  const { bedside } = useRoomState();
  return (
    <button
      type="button"
      className="spot spot-dot"
      data-spot="bedside"
      aria-label="Bedside lamp"
      aria-pressed={bedside}
      onClick={() => changeRooms({ bedside: !bedside })}
    />
  );
}

/** Starts a drag on a handle and keeps it even when the pointer leaves the handle. */
function dragging(move: (x: number, y: number) => void) {
  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      event.currentTarget.setPointerCapture(event.pointerId);
      event.currentTarget.dataset.dragging = "";
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) move(event.clientX, event.clientY);
    },
    onLostPointerCapture(event: PointerEvent<HTMLElement>) {
      delete event.currentTarget.dataset.dragging;
    },
  };
}

/** Arrow keys take one step, Page Up and Page Down take ten, Home and End go to the ends. */
function steps(change: (by: number) => void) {
  return (event: KeyboardEvent) => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10, End: 1e6, Home: -1e6 }[event.key];
    if (by === undefined) return;
    event.preventDefault();
    change(by);
  };
}

const STORIES: readonly [year: number, story: string][] = [
  [1939, "Marvel Comics #1 comes out."],
  [1941, "Captain America gets his first comic."],
  [1961, "The Fantastic Four begin."],
  [1962, "Spider-Man, Hulk and Thor appear for the first time."],
  [1963, "Iron Man, the X-Men and the Avengers begin."],
  [1974, "Wolverine shows up in a Hulk comic."],
  [1992, "X-Men: The Animated Series starts on TV."],
  [2000, "X-Men is in cinemas."],
  [2002, "Spider-Man is in cinemas."],
  [2008, "Iron Man starts the Marvel Cinematic Universe."],
  [2012, "The Avengers is in cinemas."],
  [2019, "Avengers: Endgame is in cinemas."],
  [2021, "WandaVision starts on TV."],
];

function storyAt(year: number) {
  const [when, story] = STORIES.findLast(([start]) => start <= year) ?? STORIES[0];
  return `${when}: ${story}`;
}

function Ball() {
  const { story } = useRoomState();
  const year = yearAt(story);

  function roll(x: number, y: number) {
    const pointer = pointIn("U", x, y, BALL.height);
    const now = getRoomState().story;
    let best = now;
    let least = Infinity;
    for (let i = 0; i <= 200; i++) {
      const cost = distance(trackAt(i / 200), pointer) + Math.abs(i / 200 - now) * 1.5;
      if (cost < least) [least, best] = [cost, i / 200];
    }
    changeRooms({ story: best });
  }

  return (
    <div
      role="slider"
      tabIndex={0}
      className="spot spot-round spot-drag"
      data-spot="ball"
      aria-label="Year"
      aria-valuemin={FIRST_YEAR}
      aria-valuemax={LAST_YEAR}
      aria-valuenow={year}
      aria-valuetext={`${year}. ${storyAt(year)}`}
      onKeyDown={steps((by) => changeRooms({ story: clamp(getRoomState().story + by / (LAST_YEAR - FIRST_YEAR)) }))}
      {...dragging(roll)}
    />
  );
}

function PlotEdges() {
  const state = useRoomState();
  const size = `${perches(state).toFixed(1)} perches`;

  return (["top", "right"] as const).map((edge) => {
    const [low, high] = PLOT_LIMITS[edge];
    const set = (value: number) => {
      const { plot } = getRoomState();
      changeRooms({ plot: { ...plot, [edge]: clamp(value, low, high) } });
    };
    const bigger = edge === "top" ? -1 : 1;
    return (
      <div
        key={edge}
        role="slider"
        tabIndex={0}
        className="spot spot-dot spot-drag"
        data-spot={`edge-${edge}`}
        aria-label={edge === "top" ? "Back edge of the plot" : "Side edge of the plot"}
        aria-orientation={edge === "top" ? "vertical" : "horizontal"}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(((edge === "top" ? high - state.plot.top : state.plot.right - low) / (high - low)) * 100)}
        aria-valuetext={size}
        onKeyDown={steps((by) => set(getRoomState().plot[edge] + by * 0.1 * bigger))}
        {...dragging((x, y) => set(pointIn("L", x, y, PLOT_WALL)[edge === "top" ? 1 : 0]))}
      />
    );
  });
}
