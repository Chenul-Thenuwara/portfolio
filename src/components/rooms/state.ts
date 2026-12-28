import { useSyncExternalStore } from "react";
import type { RoomId } from "./letters";

/** Everything a visitor can change inside the rooms. */
export interface RoomState {
  /** Which film is running in the cinema. */
  film: number;
  /** The lamps at home: table, bed, sofa and kitchen. */
  lamps: readonly boolean[];
  /** Laptops waiting for help in the office, by desk number. */
  broken: readonly number[];
  /** The lamp next to the bed. */
  bedside: boolean;
  /** Where the ball sits on the story track: 0 is 1939, 1 is this year. */
  story: number;
  /** The two edges of the plot of land that can be moved. */
  plot: { readonly top: number; readonly right: number };
}

export const FIRST_YEAR = 1939;
export const LAST_YEAR = 2026;
export const PLOT_LIMITS = { top: [-5.6, -0.5], right: [1, 4] } as const;

let state: RoomState = {
  film: 0,
  lamps: [true, false, false, false],
  broken: [1, 5, 6],
  bedside: true,
  story: 0.35,
  plot: { top: -5, right: 3.2 },
};
let place: RoomId | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

export const getRoomState = () => state;

export function changeRooms(patch: Partial<RoomState>) {
  state = { ...state, ...patch };
  tell();
}

/** The room the visitor is in, so the menu can show it. */
export function setPlace(room: RoomId | null) {
  if (room === place) return;
  place = room;
  tell();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const nowhere = () => null;

export const useRoomState = () => useSyncExternalStore(subscribe, getRoomState, getRoomState);
export const usePlace = () => useSyncExternalStore(subscribe, () => place, nowhere);

export const yearAt = (story: number) => FIRST_YEAR + Math.round(story * (LAST_YEAR - FIRST_YEAR));
