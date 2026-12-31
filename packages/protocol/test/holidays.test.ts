import { describe, expect, it } from "vitest";
import {
  DAYS_AROUND,
  FIRST_YEAR,
  HOLIDAYS,
  LAST_YEAR,
  type Holiday,
  decodeAdminMessage,
  NO_QUESTS,
  decodeServerMessage,
  encodeMessage,
  holidayOn,
  holidaysOn,
} from "../src";

const DAY = 86_400_000;
const text = (time: number): string => new Date(time).toISOString().slice(0, 10);
const plus = (day: string, days: number): string => text(Date.parse(day) + days * DAY);
/** Every day of the years the tables cover. */
const ALL: string[] = [];
for (let t = Date.UTC(FIRST_YEAR, 0, 1); t < Date.UTC(LAST_YEAR + 1, 0, 1); t += DAY) {
  ALL.push(text(t));
}
/** Runs of days on which a holiday is shown; a quiet day does not end one. */
function windows(holiday: Holiday): [string, string][] {
  const found: [string, string][] = [];
  for (const day of ALL) {
    if (!holidaysOn(day).includes(holiday)) continue;
    const last = found.at(-1);
    if (last && Date.parse(day) - Date.parse(last[1]) <= 3 * DAY) last[1] = day;
    else found.push([day, day]);
  }
  return found;
}

describe("the calendar of holidays", () => {
  it("covers at least five years with every holiday in each", () => {
    expect(LAST_YEAR - FIRST_YEAR).toBeGreaterThanOrEqual(5);
    for (let year = FIRST_YEAR; year <= LAST_YEAR; year++) {
      const seen = new Set(ALL.filter((d) => d.startsWith(`${year}`)).flatMap(holidaysOn));
      expect(
        [...HOLIDAYS].filter((h) => !seen.has(h)),
        String(year),
      ).toEqual([]);
    }
  });

  it.each<[Holiday, string]>([
    ["valentine", "2027-02-14"],
    ["lunarnewyear", "2027-02-06"],
    ["carnival", "2027-02-09"],
    ["holi", "2027-03-22"],
    ["passover", "2027-04-22"],
    ["easter", "2027-03-28"],
    ["vesak", "2027-05-20"],
    ["eidaladha", "2027-05-16"],
    ["midautumn", "2027-09-15"],
    ["harvest", "2027-10-04"],
    ["halloween", "2027-10-31"],
    ["diwali", "2027-10-29"],
  ])("shows %s from 14 days before %s to 14 days after", (holiday, day) => {
    expect(DAYS_AROUND).toBe(14);
    const run = windows(holiday).find(([from, to]) => from <= day && day <= to)!;
    // A quiet day at the edge of a window shortens it.
    const isQuiet = (d: string): boolean => holidaysOn(d).length === 0;
    if (!isQuiet(plus(day, -14))) expect(run[0]).toBe(plus(day, -14));
    if (!isQuiet(plus(day, 14))) expect(run[1]).toBe(plus(day, 14));
    expect(holidaysOn(plus(day, -15))).not.toContain(holiday);
    expect(holidaysOn(plus(day, 15))).not.toContain(holiday);
  });

  it("goes over the turn of the year", () => {
    expect(windows("newyear")).toContainEqual(["2026-12-18", "2027-01-15"]);
    expect(windows("christmas")).toContainEqual(["2026-12-11", "2027-01-08"]);
    // Hanukkah of 2027 begins on 25 December.
    expect(windows("hanukkah")).toContainEqual(["2027-12-11", "2028-01-08"]);
    // Two months of Ramadan begin in 2030, the second in December.
    expect(holidaysOn("2030-12-20")).toContain("ramadan");
    expect(holidaysOn("2031-02-07")).toContain("ramadan");
    expect(holidaysOn("2031-02-08")).not.toContain("ramadan");
  });

  it("shows Ramadan from two weeks before it to two weeks after Eid, and Pride all June", () => {
    expect(windows("ramadan")).toContainEqual(["2027-01-25", "2027-03-23"]);
    expect(windows("pride")).toContainEqual(["2027-05-18", "2027-07-14"]);
  });

  it("shows nothing on days of fasting or mourning", () => {
    const quiet = [
      "2027-01-27", // Holocaust Remembrance Day
      "2027-02-10", // Ash Wednesday
      "2027-03-26", // Good Friday
      "2027-05-04", // Yom HaShoah
      "2027-06-15", // Ashura
      "2027-10-11", // Yom Kippur
      "2027-11-11", // end of the First World War
    ];
    for (const day of quiet) {
      expect(holidaysOn(day), day).toEqual([]);
      expect(holidayOn(day, 1), day).toBeUndefined();
      expect(holidaysOn(plus(day, -1)).length + holidaysOn(plus(day, 1)).length).toBeGreaterThan(0);
    }
  });

  it("gives the floors those of a day in turn, and the yard none", () => {
    expect(holidaysOn("2026-12-22")).toEqual(["newyear", "christmas"]);
    expect([0, 1, 2, 3, 4].map((level) => holidayOn("2026-12-22", level))).toEqual([
      undefined,
      "newyear",
      "christmas",
      "newyear",
      "christmas",
    ]);
    expect(holidayOn("2027-08-20", 1)).toBeUndefined();
  });

  it("takes no nonsense for a day, and goes on with the fixed days after its tables", () => {
    for (const day of ["", "today", "2027-13-01", "2027-2-6"]) expect(holidaysOn(day)).toEqual([]);
    expect(holidaysOn("2040-10-31")).toEqual(["halloween"]);
  });
});

describe("messages about decorations", () => {
  const empty = { open: [], broken: [], traps: [], drops: [], chests: [] };
  const shop = { offers: [], proposals: [], bought: [], shopped: 0, needed: 1 };
  const quest = NO_QUESTS;
  const floor = {
    type: "floor",
    seed: 1,
    level: 1,
    ...empty,
    gold: 0,
    camp: 0,
    intro: 0,
    depart: 0,
    load: 0,
    stairs: false,
    questMarks: false,
    floorMap: false,
    secret: { found: 0, beaten: 0, step: 0, lit: [0, 0, 0] as number[], hint: false, ring: null },
    shrines: { count: 0, used: 0 },
    shop,
    quest,
  } as const;

  it("carry whose surprise a floor has", () => {
    for (const holiday of ["", ...HOLIDAYS] as const) {
      const message = { ...floor, holiday };
      expect(decodeServerMessage(encodeMessage(message))).toEqual(message);
    }
    expect(decodeServerMessage(JSON.stringify({ ...floor, holiday: "birthday" }))).toBeUndefined();
    expect(decodeServerMessage(JSON.stringify(floor))).toBeUndefined();
  });

  it("carry the lead's switch", () => {
    for (const on of [true, false]) {
      expect(decodeAdminMessage(JSON.stringify({ type: "decorations", on }))).toEqual({
        type: "decorations",
        on,
      });
      const state = {
        type: "state",
        phase: "lobby",
        locked: false,
        shared: true,
        decorations: on,
        quests: 0,
        pictures: "none",
      } as const;
      expect(decodeServerMessage(encodeMessage(state))).toEqual(state);
    }
    expect(decodeAdminMessage('{"type":"decorations","on":"no"}')).toBeUndefined();
  });
});
