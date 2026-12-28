import type { CSSProperties, ElementType } from "react";
import { layoutWord } from "./alphabet";

/** A heading made of standing block letters. The text itself stays in the page. */
export default function BlockWord({ as: Heading = "h2", children, id }: { as?: ElementType; children: string; id?: string }) {
  return (
    <Heading id={id} className="block-word">
      {children.split(" ").map((word, i) => (
        <span key={i}>
          {i > 0 && " "}
          <span data-word={word} style={{ "--letters": layoutWord(word).width / 10 } as CSSProperties}>
            {word}
          </span>
        </span>
      ))}
    </Heading>
  );
}
