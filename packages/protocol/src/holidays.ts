/**
 * Which holiday surprise is on which floor on a given day (docs/specs/holidays.md). A day comes in
 * as text, "2027-02-06": nothing in here reads a clock. The game server decides for a session, so
 * that players in different time zones see the same; local play asks for itself.
 */

/** In the order of the year. Each has a picture page `fest-<id>` in the game. */
export const HOLIDAYS = [
  "newyear",
  "lunarnewyear",
  "valentine",
  "carnival",
  "holi",
  "ramadan",
  "passover",
  "easter",
  "vesak",
  "eidaladha",
  "pride",
  "midautumn",
  "roshhashanah",
  "harvest",
  "halloween",
  "diwali",
  "hanukkah",
  "christmas",
] as const;
export type Holiday = (typeof HOLIDAYS)[number];

export const isHoliday = (value: unknown): value is Holiday =>
  (HOLIDAYS as readonly unknown[]).includes(value);

/** Shown from this many days before the day to as many after it. */
export const DAYS_AROUND = 14;

/** The years the tables below cover, whole. After the last one only the fixed days go on. */
export const FIRST_YEAR = 2026;
export const LAST_YEAR = 2032;

/** The same day every year, as month and day; Pride is the whole of June. */
const FIXED: Partial<Record<Holiday, readonly [from: string, to: string]>> = {
  newyear: ["01-01", "01-01"],
  valentine: ["02-14", "02-14"],
  pride: ["06-01", "06-30"],
  harvest: ["10-04", "10-04"],
  halloween: ["10-31", "10-31"],
  christmas: ["12-25", "12-25"],
};

const EASTER = [
  ...["2026-04-05", "2027-03-28", "2028-04-16", "2029-04-01"],
  ...["2030-04-21", "2031-04-13", "2032-03-28"],
];
/** The first day of Ramadan and Eid al-Fitr. */
const RAMADAN = [
  ["2026-02-18", "2026-03-20"],
  ["2027-02-08", "2027-03-09"],
  ["2028-01-28", "2028-02-26"],
  ["2029-01-16", "2029-02-14"],
  ["2030-01-05", "2030-02-04"],
  ["2030-12-26", "2031-01-24"],
  ["2031-12-16", "2032-01-14"],
  ["2032-12-04", "2033-01-03"],
] as const;

/**
 * Those that move. Where the dates come from, and how sure they are: docs/specs/holidays.md. A
 * festival that begins in the evening stands under the day after; all may differ by a day from
 * place to place, which two weeks either way make up for.
 */
const MOVING: Partial<Record<Holiday, readonly string[]>> = {
  lunarnewyear: [
    ...["2026-02-17", "2027-02-06", "2028-01-26", "2029-02-13"],
    ...["2030-02-03", "2031-01-23", "2032-02-11"],
  ],
  holi: [
    ...["2026-03-04", "2027-03-22", "2028-03-11", "2029-03-01"],
    ...["2030-03-20", "2031-03-09", "2032-03-27"],
  ],
  passover: [
    ...["2026-04-02", "2027-04-22", "2028-04-11", "2029-03-31"],
    ...["2030-04-18", "2031-04-08", "2032-03-27"],
  ],
  easter: EASTER,
  vesak: [
    ...["2026-05-01", "2027-05-20", "2028-05-08", "2029-05-27"],
    ...["2030-05-17", "2031-05-07", "2032-05-25"],
  ],
  eidaladha: [
    ...["2026-05-27", "2027-05-16", "2028-05-05", "2029-04-24"],
    ...["2030-04-13", "2031-04-02", "2032-03-22"],
  ],
  midautumn: [
    ...["2026-09-25", "2027-09-15", "2028-10-03", "2029-09-22"],
    ...["2030-09-12", "2031-10-01", "2032-09-19"],
  ],
  roshhashanah: [
    ...["2026-09-12", "2027-10-02", "2028-09-21", "2029-09-10"],
    ...["2030-09-28", "2031-09-18", "2032-09-06"],
  ],
  diwali: [
    ...["2026-11-08", "2027-10-29", "2028-10-17", "2029-11-05"],
    ...["2030-10-26", "2031-11-14", "2032-11-02"],
  ],
  hanukkah: [
    ...["2026-12-05", "2027-12-25", "2028-12-13", "2029-12-02"],
    ...["2030-12-21", "2031-12-10", "2032-11-28"],
  ],
};

const DAY_MS = 86_400_000;
/** Days since 1970; NaN if it is no such day. */
const number = (day: string): number =>
  /^\d{4}-\d\d-\d\d$/.test(day) ? Date.parse(`${day}T00:00:00Z`) / DAY_MS : NaN;

type Span = readonly [from: number, to: number];
const shifted = (days: readonly string[], by: number): number[] => days.map((d) => number(d) + by);
const single = (days: readonly string[]): Span[] => days.map((d) => [number(d), number(d)]);

/** Days of fasting or mourning on which nothing is shown, whatever else is near. */
const QUIET: ReadonlySet<number> = new Set([
  // Ash Wednesday and Good Friday.
  ...shifted(EASTER, -46),
  ...shifted(EASTER, -2),
  // Yom Kippur, nine days after Rosh Hashanah.
  ...shifted(MOVING.roshhashanah!, 9),
  ...[
    // Yom HaShoah.
    ...["2026-04-14", "2027-05-04", "2028-04-24", "2029-04-12"],
    ...["2030-04-30", "2031-04-21", "2032-04-08"],
    // Tisha B'Av.
    ...["2026-07-23", "2027-08-12", "2028-08-01", "2029-07-22"],
    ...["2030-08-08", "2031-07-29", "2032-07-18"],
    // Ashura.
    ...["2026-06-25", "2027-06-15", "2028-06-03", "2029-05-23"],
    ...["2030-05-13", "2031-05-02", "2032-04-20"],
  ].map(number),
]);
/** The same every year: Holocaust Remembrance Day and the end of the First World War. */
const QUIET_FIXED = ["01-27", "11-11"];

function spans(holiday: Holiday, year: number): Span[] {
  if (holiday === "ramadan") return RAMADAN.map(([from, to]) => [number(from), number(to)]);
  // Shrove Tuesday.
  if (holiday === "carnival") return shifted(EASTER, -47).map((day) => [day, day]);
  const fixed = FIXED[holiday];
  if (!fixed) return single(MOVING[holiday]!);
  // Its two weeks may reach over the turn of the year.
  return [year - 1, year, year + 1].map((y) => [
    number(`${y}-${fixed[0]}`),
    number(`${y}-${fixed[1]}`),
  ]);
}

/** All whose time it is on a day, in the order of the list; none on a quiet day. */
export function holidaysOn(day: string): Holiday[] {
  const today = number(day);
  if (Number.isNaN(today) || QUIET.has(today) || QUIET_FIXED.includes(day.slice(5))) return [];
  return HOLIDAYS.filter((holiday) =>
    spans(holiday, Number(day.slice(0, 4))).some(
      ([from, to]) => today >= from - DAYS_AROUND && today <= to + DAYS_AROUND,
    ),
  );
}

/**
 * The one a floor gets: when it is the time of several, the floors take them in turn, beginning
 * with floor 1. The yard above ground has none.
 */
export function holidayOn(day: string, level: number): Holiday | undefined {
  const active = holidaysOn(day);
  return level < 1 ? undefined : active[(level - 1) % active.length];
}
