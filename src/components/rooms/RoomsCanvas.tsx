"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { startStage, type Stage } from "./stage";

/** The canvas behind every page. It stays when the page changes, so the camera can fly. */
export default function RoomsCanvas() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const path = usePathname();

  useEffect(() => {
    if (!canvas.current) return;
    const running = startStage(canvas.current);
    stage.current = running;
    return () => {
      stage.current = null;
      running.stop();
    };
  }, []);

  useEffect(() => {
    stage.current?.refresh();
  }, [path]);

  return (
    <div className="backdrop" aria-hidden="true">
      <canvas ref={canvas} className="stage" />
    </div>
  );
}
