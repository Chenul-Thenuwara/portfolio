"use client";

import { useSyncExternalStore } from "react";
import { festivalNow } from "@/data/festivals";

const never = () => () => {};
const nothing = () => null;

/** What to do on the first screen. On a festival it says what is different today. */
export default function FestivalHint() {
  const today = useSyncExternalStore(never, festivalNow, nothing);
  const { greeting, hint } = today?.festival ?? {};
  if (!hint) {
    return (
      <>
        <span className="with-mouse">Your mouse is the lamp</span>
        <span className="with-touch">Your finger is the lamp</span>
        <span className="moves">, and people follow it</span>.
      </>
    );
  }
  return (
    <span className="festival-hint">
      {greeting}{" "}
      <span className="moves">
        <span className="with-mouse">{hint}</span>
        <span className="with-touch">{hint.replace("Click", "Tap").replace("click", "tap").replace("Point at", "Touch")}</span>
      </span>
    </span>
  );
}
