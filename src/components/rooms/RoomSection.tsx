import type { ReactNode } from "react";
import type { Project } from "@/types/project";
import BlockWord from "./BlockWord";
import { RoomAnswer, RoomControls } from "./controls";

interface Props {
  project: Project;
  as?: "h1" | "h2";
  id?: string;
  /** Replaces the line about the letter. */
  children?: ReactNode;
  /** Leaves out the things to try. */
  quiet?: boolean;
}

/** One room with its name next to it. The canvas draws the room into the empty frame. */
export default function RoomSection({ project, as = "h2", id, children, quiet }: Props) {
  const { letter, name, line, hint } = project;
  return (
    <section id={id} className="room" data-shot="room" data-room={letter} data-short={as === "h1" || quiet ? "" : undefined}>
      <div className="room-pin" data-pin>
        <div className="room-caption" data-caption>
          <BlockWord as={as}>{name}</BlockWord>
          {children ?? <p className="room-line">{line}</p>}
          {!quiet && (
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
          )}
        </div>
        <div className="room-frame" data-frame />
        {!quiet && <RoomControls room={letter} />}
      </div>
    </section>
  );
}
