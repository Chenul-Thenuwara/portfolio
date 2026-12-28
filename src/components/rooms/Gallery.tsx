import type { CSSProperties } from "react";
import type { Picture } from "@/types/project";
import Slab, { shapeOf } from "./Slab";

/** The width of the page and the space between two pictures, in pixels. */
const WIDE = 1344;
const GAP = 45;
/** No picture gets higher than this, and rows of screenshots look best at the second one. */
const HIGHEST = 544;
const GOOD = 400;

const ratioOf = ({ src }: Picture) => src.width / src.height;

interface Row {
  pictures: Picture[];
  /** All ratios together: the width of a row that is 1 high. */
  sum: number;
  height: number;
  /** How far the row is from a good one. */
  cost: number;
}

function rowOf(pictures: Picture[], width: number): Row {
  const sum = pictures.reduce((total, picture) => total + ratioOf(picture), 0);
  const gaps = GAP * (pictures.length - 1);
  const height = Math.min(HIGHEST, (width - gaps) / sum);
  const good = pictures.every((picture) => shapeOf(picture) === "tall") ? HIGHEST : GOOD;
  const empty = 1 - (height * sum + gaps) / width;
  const lone = pictures.length === 1 ? 0.1 : 0;
  return { pictures, sum, height, cost: Math.log(height / good) ** 2 + empty ** 2 + lone };
}

/** Of all ways to break the pictures into rows, the one with the most even rows. */
function intoRows(pictures: Picture[], width: number): Row[] {
  const best: { cost: number; rows: Row[] }[] = [{ cost: 0, rows: [] }];
  for (let end = 1; end <= pictures.length; end++) {
    for (let start = 0; start < end; start++) {
      const row = rowOf(pictures.slice(start, end), width);
      const cost = best[start].cost + row.cost;
      if (!best[end] || cost < best[end].cost) best[end] = { cost, rows: [...best[start].rows, row] };
    }
  }
  return best[pictures.length].rows;
}

/** On phones, wide pictures fill the screen and all others stand in pairs. */
function onPhones(pictures: Picture[]): string[] {
  let paired = false;
  return pictures.map((picture, i) => {
    const shape = shapeOf(picture);
    if (shape === "wide") {
      paired = false;
      return "92vw";
    }
    const next = pictures[i + 1];
    const alone = !paired && (!next || shapeOf(next) === "wide");
    paired = !paired;
    return alone && shape === "square" ? "92vw" : "46vw";
  });
}

/** Screenshots in rows. All pictures of a row have the same height. */
export default function Gallery({ pictures, width = WIDE }: { pictures: Picture[]; width?: number }) {
  const phone = new Map(onPhones(pictures).map((size, i) => [pictures[i], size]));
  return (
    <div className="gallery">
      {intoRows(pictures, width).map(({ pictures: row, sum, height }) => (
        <div key={row[0].src.src} className="gallery-row" style={{ "--sum": sum, "--gaps": row.length - 1 } as CSSProperties}>
          {row.map((picture) => {
            const share = Math.ceil((ratioOf(picture) / sum) * 92);
            const largest = Math.ceil(ratioOf(picture) * height);
            return (
              <Slab
                key={picture.src.src}
                picture={picture}
                larger
                height={22}
                sizes={`(max-width: 760px) ${phone.get(picture)}, (max-width: 2000px) min(${share}vw, ${largest}px), ${Math.ceil(largest * 1.4)}px`}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}
