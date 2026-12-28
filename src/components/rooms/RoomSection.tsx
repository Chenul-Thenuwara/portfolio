import type { ReactNode } from "react";
import type { Project } from "@/types/project";
import BlockWord from "./BlockWord";
import { RoomAnswer, RoomControls } from "./controls";

interface Props {
  project: Project;
  id?: string;
  /** The first or the last room on a project's own page. */
  place?: "start" | "next";
  /** Replaces the line about the letter. */
  children?: ReactNode;
}

/** One room with its name next to it. The canvas draws the room into the empty frame. */
export default function RoomSection({ project, id, place, children }: Props) {
  const { letter, name, line, hint } = project;
  const game = (
    <>
      <p className="room-hint">
        {hint.startsWith("Click ") ? (
          <>
            <span className="with-mouse">Click</span>
            <span className="with-touch">Tap</span>
            {hint.slice("Click".length)}
          </>
        ) : (
          hint
        )}
      </p>
      <RoomAnswer room={letter} />
    </>
  );
  return (
    <section id={id} className="room" data-shot="room" data-room={letter} data-place={place}>
      <div className="room-pin" data-pin>
        <div className="room-caption" data-text>
          <BlockWord as={place === "start" ? "h1" : "h2"}>{name}</BlockWord>
          {children ?? <p className="room-line">{line}</p>}
          {!place && game}
        </div>
        <div className="room-side">
          <div className="room-frame" data-frame />
          {place === "start" && <div data-text>{game}</div>}
        </div>
        {place !== "next" && <RoomControls room={letter} />}
      </div>
    </section>
  );
}
