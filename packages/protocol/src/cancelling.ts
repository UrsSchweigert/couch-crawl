/**
 * What comes back when the team lead cancels a session that is paid (owner, 2026-12-26, #115;
 * docs/specs/accounts-booking.md). A booking keeps the numbers it was requested at: whoever changes
 * one of them changes `CREDIT_HOURS` too, or tells the pages from before it apart in another way.
 */
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** At least this long before the start, all of it comes back as credit; later nothing does. */
export const CREDIT_HOURS = 24;

/**
 * At least `hours` before the start it can also be money: all of it within `days` after we have
 * confirmed the booking, after that `percent` of it.
 */
export interface MoneyBack {
  days: number;
  hours: number;
  percent: number;
}
export const MONEY_BACK: Readonly<MoneyBack> = { days: 14, hours: 48, percent: 80 };

/**
 * What a page has said would come back, and the lead has chosen: all as money, the smaller part as
 * money, all as credit, or nothing. The last two are as old as #100.
 */
export const CHOICES = ["money", "part", "back", "none"] as const;
export type Choice = (typeof CHOICES)[number];

/** The last moments at which all money, some money, and a credit come back. */
export interface CancelTimes<T = number> {
  /** Missing while we have not confirmed it: then nobody knows when the days end. */
  full?: T;
  money: T;
  credit: T;
}

/** For a session at `start` that is about to be asked for. */
export function timesFor(start: number, now: number): CancelTimes {
  const money = start - MONEY_BACK.hours * HOUR;
  // Confirmed now or later, its days end after that anyway.
  const near = now + MONEY_BACK.days * DAY >= money;
  return { ...(near ? { full: money } : {}), money, credit: start - CREDIT_HOURS * HOUR };
}

/** What comes back until when, a line for each step that is still ahead. `when` writes a time. */
export function cancelSteps(
  { full, money, credit }: CancelTimes,
  now: number,
  when: (time: number) => string,
  { byCredit = false, percent = MONEY_BACK.percent, days = MONEY_BACK.days } = {},
): string[] {
  const steps: string[] = [];
  if (byCredit) {
    if (now <= credit) steps.push(`until ${when(credit)}: everything, as credit`);
  } else {
    if (full === undefined && now <= money) {
      steps.push(
        `within ${days} days after we confirm it, but not after ${when(money)}: everything you ` +
          "paid, as money or as credit",
        `after those ${days} days, until ${when(money)}: ${percent}% of it as money, or 100% as credit`,
      );
    } else if (full !== undefined) {
      if (now <= full) {
        steps.push(`until ${when(full)}: everything you paid, as money or as credit`);
      }
      if (now <= money && full < money) {
        steps.push(
          `until ${when(money)}: ${percent}% of what you paid as money, or 100% as credit`,
        );
      }
    }
    if (now <= credit && money < credit) {
      steps.push(`until ${when(credit)}: 100% as credit, no money`);
    }
  }
  return [...steps, steps.length > 0 ? "after that: nothing" : "nothing comes back any more"];
}
