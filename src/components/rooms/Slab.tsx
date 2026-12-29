import Image from "next/image";
import Link from "next/link";
import type { Picture } from "@/types/project";
import type { RoomId } from "./letters";

interface Props {
  picture: Picture;
  /** Opens out of a thing in this room while you scroll. */
  opens?: RoomId;
  /** A click goes to this page. The text next to the picture has the same link. */
  to?: string;
  /** A click shows the picture larger. */
  larger?: boolean;
  sizes: string;
  /** How high it stands above the ground, in pixels. */
  height?: number;
}

/** Tall is a phone, square is anything from a form to a page of paper. */
export function shapeOf({ src: { width, height } }: Picture) {
  return height > width * 1.4 ? "tall" : height > width * 0.75 ? "square" : "wide";
}

/** A picture that stands on the ground like everything else, with real sides and a real shadow. */
export default function Slab({ picture, opens, to, larger, sizes, height = 26 }: Props) {
  const { src, alt, caption } = picture;
  const shape = shapeOf(picture);
  const radius = shape === "tall" ? 20 : 8;
  const image = <Image src={src} alt={alt} sizes={sizes} />;
  return (
    <figure className="slab" data-shape={shape} style={{ "--ratio": src.width / src.height } as React.CSSProperties}>
      <div className="slab-slot" data-slab={height} data-radius={radius} data-opens={opens} style={{ borderRadius: radius }}>
        {to ? (
          <Link href={to} prefetch={false} tabIndex={-1}>
            {image}
          </Link>
        ) : larger ? (
          <a href={src.src} data-larger>
            {image}
          </a>
        ) : (
          image
        )}
      </div>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}
