import type { Picture } from "./project";

export interface Trip {
  title: string;
  place: string;
  when: string;
  text: string;
  /** A trip without a photo isn't shown. */
  photo?: Picture;
}
