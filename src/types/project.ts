import type { StaticImageData } from "next/image";
import type { RoomId } from "@/components/rooms/letters";

export interface Picture {
  src: StaticImageData;
  alt: string;
  caption?: string;
}

export interface Project {
  slug: string;
  name: string;
  letter: RoomId;
  /** What it is, in a few words. */
  kind: string;
  /** What the room says about the letter. */
  line: string;
  /** What there is to try in the room. */
  hint: string;
  /** Two or three sentences for the home page. */
  summary: string;
  /** The picture that opens out of the room. */
  lead: Picture;
  /** Shows when someone shares the link. */
  card: StaticImageData;
  /** Longer text for the project's own page. */
  story: { title: string; text: string[]; pictures?: Picture[] }[];
  facts: { label: string; value: string }[];
  links: { label: string; href: string }[];
  /** Who made the pictures, maps and models in the screenshots. */
  credits?: string;
}
