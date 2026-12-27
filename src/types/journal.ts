export type JournalCategory =
  | "Mountains & Hikes"
  | "Beaches & Coast"
  | "Road Trips"
  | "Culture & Heritage"
  | "Life & Perspectives";

export interface JournalEntry {
  id: string;
  title: string;
  category: JournalCategory | string;
  location: string;
  date: string;
  imageUrl: string;
  caption: string;
  aspectRatio?: "portrait" | "landscape" | "square";
  highlights?: string[];
  order?: number;
  published: boolean;
}
