import type { StaticImageData } from "next/image";
import type { RoomId } from "@/components/rooms/letters";

export interface Picture {
  src: StaticImageData;
  alt: string;
  caption?: string;
}

/** A project with its own page. */
export interface Entry {
  slug: string;
  name: string;
  /** What it is, in a few words. */
  kind: string;
  /** Two or three sentences for the home page. */
  summary: string;
  /** The first and largest picture. In a room, it opens out of a thing there. */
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

/** A project that is one letter of the name. */
export interface Project extends Entry {
  letter: RoomId;
  /** What the room says about the letter. */
  line: string;
  /** What there is to try in the room. */
  hint: string;
}
