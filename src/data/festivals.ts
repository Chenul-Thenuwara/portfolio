/** A stretch of days as month-day, with the days that matter most. */
interface Days {
  from: string;
  to: string;
  main?: readonly string[];
}

export type FestivalId =
  | "new-year" | "lunar-new-year" | "mardi-gras" | "valentines-day" | "st-patricks-day" | "easter" | "april-fools" | "earth-day"
  | "cinco-de-mayo" | "mothers-day" | "pride" | "fathers-day" | "solstice" | "fourth-of-july" | "oktoberfest" | "diwali"
  | "halloween" | "day-of-the-dead" | "guy-fawkes" | "thanksgiving" | "hanukkah" | "christmas";

export interface Festival {
  id: FestivalId;
  /** The same days every year, or the days of each year for festivals that move. */
  days: Days | Readonly<Record<number, Days>>;
  /** Without one the first screen stays as it always is. */
  greeting?: string;
  /** What the visitor can do. "Click" becomes "Tap" on touch screens. */
  hint?: string;
}

export const festivals: readonly Festival[] = [
  {
    id: "new-year",
    days: { from: "12-30", to: "01-03", main: ["01-01"] },
    greeting: "Happy New Year.",
    hint: "Click the ground four times. Each firework writes a number of the new year.",
  },
  {
    id: "lunar-new-year",
    days: {
      2027: { from: "02-04", to: "02-10", main: ["02-06"] },
      2028: { from: "01-24", to: "01-30", main: ["01-26"] },
    },
    greeting: "Happy Lunar New Year.",
    hint: "The dragon follows your lamp, and every pearl makes it longer.",
  },
  {
    id: "mardi-gras",
    days: {
      2027: { from: "02-07", to: "02-09", main: ["02-09"] },
      2028: { from: "02-27", to: "02-29", main: ["02-29"] },
    },
    greeting: "Happy Mardi Gras.",
    hint: "Click to throw beads. Whoever catches them starts to dance.",
  },
  {
    id: "valentines-day",
    days: { from: "02-10", to: "02-15", main: ["02-14"] },
    greeting: "Happy Valentine’s Day.",
    hint: "Some people carry a heart. Lead two of them together with your lamp.",
  },
  {
    id: "st-patricks-day",
    days: { from: "03-15", to: "03-18", main: ["03-17"] },
    greeting: "Happy St. Patrick’s Day.",
    hint: "One clover out there has four leaves. Click it.",
  },
  {
    id: "easter",
    days: {
      2027: { from: "03-25", to: "03-29", main: ["03-28"] },
      2028: { from: "04-13", to: "04-17", main: ["04-16"] },
    },
    greeting: "Happy Easter.",
    hint: "Click an egg. Somebody small comes out and follows you.",
  },
  {
    id: "april-fools",
    days: { from: "04-01", to: "04-01", main: ["04-01"] },
    greeting: "Nothing is wrong today.",
    hint: "Point at all six letters and see what happens.",
  },
  {
    id: "earth-day",
    days: { from: "04-21", to: "04-23", main: ["04-22"] },
    greeting: "It’s Earth Day.",
    hint: "Things grow wherever you take your lamp.",
  },
  {
    id: "cinco-de-mayo",
    days: { from: "05-04", to: "05-06", main: ["05-05"] },
    greeting: "Happy Cinco de Mayo.",
    hint: "The piñata can take five hits. Click it.",
  },
  {
    id: "mothers-day",
    days: {
      2027: { from: "05-07", to: "05-09", main: ["05-09"] },
      2028: { from: "05-12", to: "05-14", main: ["05-14"] },
    },
    greeting: "Happy Mother’s Day.",
    hint: "Everybody brought flowers. Lead them to the vase.",
  },
  {
    id: "pride",
    days: { from: "06-01", to: "06-30" },
  },
  {
    id: "fathers-day",
    days: {
      2027: { from: "06-18", to: "06-20", main: ["06-20"] },
      2028: { from: "06-16", to: "06-18", main: ["06-18"] },
    },
    greeting: "Happy Father’s Day.",
    hint: "Your lamp is the wind. Swing it at the kites.",
  },
  {
    id: "solstice",
    days: { from: "06-20", to: "06-22", main: ["06-21"] },
    greeting: "It’s the summer solstice.",
    hint: "Sunflowers open for your lamp. Wake them all.",
  },
  {
    id: "fourth-of-july",
    days: { from: "07-03", to: "07-05", main: ["07-04"] },
    greeting: "Happy Fourth of July.",
    hint: "Click to put up rockets. They all go off when you stop.",
  },
  {
    id: "oktoberfest",
    days: { from: "09-20", to: "10-05" },
    greeting: "It’s Oktoberfest.",
    hint: "Lead people to a table. When it’s full, they say cheers.",
  },
  {
    id: "diwali",
    days: {
      2027: { from: "10-27", to: "10-31", main: ["10-29"] },
      2028: { from: "10-15", to: "10-19", main: ["10-17"] },
    },
    greeting: "Happy Diwali.",
    hint: "Light the small lamps with yours, and the pattern on the ground grows.",
  },
  {
    id: "halloween",
    days: { from: "10-24", to: "11-01", main: ["10-31"] },
    greeting: "Happy Halloween.",
    hint: "The pumpkins only move when your lamp is somewhere else.",
  },
  {
    id: "day-of-the-dead",
    days: { from: "11-01", to: "11-03", main: ["11-01", "11-02"] },
    greeting: "It’s the Day of the Dead.",
    hint: "Light the candles. Each one brings a butterfly.",
  },
  {
    id: "guy-fawkes",
    days: { from: "11-05", to: "11-06", main: ["11-05"] },
    greeting: "It’s Bonfire Night.",
    hint: "Lead people to the fire. Everybody brings some wood.",
  },
  {
    id: "thanksgiving",
    days: {
      2027: { from: "11-22", to: "11-26", main: ["11-25"] },
      2028: { from: "11-20", to: "11-24", main: ["11-23"] },
    },
    greeting: "Happy Thanksgiving.",
    hint: "The squirrel wants the acorns. Blow the leaves away with your lamp.",
  },
  {
    id: "hanukkah",
    days: {
      2027: { from: "12-24", to: "01-01", main: ["12-24"] },
      2028: { from: "12-12", to: "12-20", main: ["12-12"] },
    },
    greeting: "Happy Hanukkah.",
    hint: "Click the dreidel to spin it. There’s one more candle every night.",
  },
  {
    id: "christmas",
    days: { from: "12-15", to: "12-26", main: ["12-25"] },
    greeting: "Merry Christmas.",
    hint: "Push a snowball with your lamp until it’s large, then roll it into the others.",
  },
];

const DAY = 86_400_000;

/** Counts days, so that summer time doesn't matter. */
const dayOf = (year: number, monthDay: string) => {
  const [month, day] = monthDay.split("-").map(Number);
  return Date.UTC(year, month - 1, day) / DAY;
};

/** When a festival that started in this year goes on, in days. */
function spanOf({ days }: Festival, year: number) {
  const own = "from" in days ? (days as Days) : (days as Readonly<Record<number, Days>>)[year];
  if (!own) return null;
  const from = dayOf(year, own.from);
  const inYear = (monthDay: string) => dayOf(monthDay < own.from ? year + 1 : year, monthDay);
  return { from, to: inYear(own.to), main: (own.main ?? []).map(inYear) };
}

export interface Today {
  festival: Festival;
  /** 0 on its first day. */
  day: number;
}

/**
 * The festival of a day. Some of them overlap: then the one whose main day it is wins, and after that the shorter one,
 * so that nothing is hidden by something that lasts for weeks.
 */
export function festivalOn(date: Date): Today | null {
  const year = date.getFullYear();
  const today = Date.UTC(year, date.getMonth(), date.getDate()) / DAY;
  let best: (Today & { rank: number }) | null = null;
  for (const festival of festivals) {
    for (const start of [year - 1, year]) {
      const span = spanOf(festival, start);
      if (!span || today < span.from || today > span.to) continue;
      const rank = span.main.includes(today) ? 0 : 1 + span.to - span.from;
      if (!best || rank < best.rank) best = { festival, day: today - span.from, rank };
    }
  }
  return best && { festival: best.festival, day: best.day };
}

let now: Today | null | undefined;

/** Today's festival for this visitor. `?festival=halloween` shows any of them on any day, and `?festival=none` hides it. */
export function festivalNow(): Today | null {
  if (now === undefined) {
    const wish = new URLSearchParams(window.location.search).get("festival");
    const wished = festivals.find(({ id }) => id === wish);
    now = wished ? { festival: wished, day: 7 } : wish === "none" ? null : festivalOn(new Date());
  }
  return now;
}
