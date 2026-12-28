"use client";

import { useSyncExternalStore } from "react";

function subscribe(listener: () => void) {
  const watcher = new MutationObserver(listener);
  watcher.observe(document.documentElement, { attributeFilter: ["data-lights"] });
  return () => watcher.disconnect();
}

const areOn = () => document.documentElement.dataset.lights !== "off";

function flip() {
  const on = areOn();
  document.documentElement.dataset.lights = on ? "off" : "on";
  try {
    localStorage.setItem("portfolio-theme", on ? "dark" : "light");
  } catch {
    // Private windows can refuse to save. The switch still works for this visit.
  }
}

export default function LightSwitch({ size = "small" }: { size?: "small" | "large" }) {
  const on = useSyncExternalStore(subscribe, areOn, () => true);
  return (
    <button type="button" role="switch" aria-checked={on} aria-label="Lights" className="light-switch" data-size={size} onClick={flip}>
      <span />
    </button>
  );
}
