import Image from "next/image";
import type { Picture } from "@/types/project";
import type { RoomId } from "./letters";

interface Props {
  picture: Picture;
  /** Opens out of a thing in this room while you scroll. */
  opens?: RoomId;
  sizes: string;
  /** How high it stands above the ground, in pixels. */
  height?: number;
}

/** A picture that stands on the ground like everything else, with real sides and a real shadow. */
export default function Slab({ picture: { src, alt, caption }, opens, sizes, height = 26 }: Props) {
  const tall = src.height > src.width * 1.4;
  const radius = tall ? 20 : 8;
  return (
    <figure className="slab" data-shape={tall ? "tall" : "wide"} style={{ "--ratio": src.width / src.height } as React.CSSProperties}>
      <div className="slab-slot" data-slab={height} data-radius={radius} data-opens={opens} style={{ borderRadius: radius }}>
        <Image src={src} alt={alt} sizes={sizes} />
      </div>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}
