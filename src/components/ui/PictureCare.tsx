"use client";

import { useEffect } from "react";

/** Seconds to wait before each new try. */
const WAITS = [2, 5, 15, 40];

function loadAgain(image: HTMLImageElement) {
  const address = image.getAttribute("src");
  // Setting the same address starts a new download.
  if (address && image.complete && !image.naturalWidth) image.src = address;
}

/** Pictures that fail to load try again by themselves, and also when the visitor or the connection comes back. */
export default function PictureCare() {
  useEffect(() => {
    const tries = new WeakMap<HTMLImageElement, number>();
    const failed = ({ target }: Event) => {
      if (!(target instanceof HTMLImageElement)) return;
      const n = tries.get(target) ?? 0;
      tries.set(target, n + 1);
      if (n < WAITS.length) window.setTimeout(loadAgain, WAITS[n] * 1000, target);
    };
    const loadAll = () => {
      if (!document.hidden) [...document.images].forEach(loadAgain);
    };

    document.addEventListener("error", failed, true);
    document.addEventListener("visibilitychange", loadAll);
    window.addEventListener("online", loadAll);
    loadAll();
    return () => {
      document.removeEventListener("error", failed, true);
      document.removeEventListener("visibilitychange", loadAll);
      window.removeEventListener("online", loadAll);
    };
  }, []);

  return null;
}
