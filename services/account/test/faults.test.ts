/** When a session counts as failed through our fault (#129), case by case and at each boundary. */
import { nothingPlayed, type Look, type StayCounts } from "@couch-crawl/protocol";
import { describe, expect, it } from "vitest";
import type { Booking } from "../src/database";
import {
  SETTLE_MS,
  afterLook,
  afterReport,
  hearing,
  isLastLook,
  isToJudge,
  verdictOf,
  type Signs,
} from "../src/faults";
import { DAY, HOUR, START } from "./helpers";

const MINUTE = 60_000;
const NOTHING = { money: false, other: false };
const booking = (more: Partial<Booking> = {}): Booking => ({
  ...{ id: "b", email: "lead@example.test", kind: "play", size: "small", start: START },
  ...{ code: "ABCDEFGH", state: "booked", held: ["small"] },
  ...more,
});

/** The timer looks every 5 minutes; `away`: from which to which minute it finds nobody. */
function watched(away: [number, number][], more: Partial<Booking> = {}, every = 5): Booking {
  let one = booking(more);
  const last = one.kind === "trial" ? 60 : 240;
  for (let minute = -10; minute < last; minute += every) {
    const up = !away.some(([from, to]) => minute >= from && minute <= to);
    one = { ...one, looks: afterLook(one, up, START + minute * MINUTE) };
  }
  return one;
}
const NEVER_IN: Signs = { asked: true, missed: true };
const CAME: Signs = { ...NEVER_IN, opened: true };
const verdict = (one: Booking, given = NOTHING) => verdictOf(one, given);
const doubts = (one: Booking, given = NOTHING) => (verdict(one, given) as Look).doubts;
const stays = (n: number, failed: number): StayCounts => ({
  ...{ version: "dev", n, failed, crashes: 0, stalls: 0, kinds: {}, latest: [] },
});
const played = (n: number, failed: number) => ({
  a: { ...nothingPlayed(), players: n, stays: stays(n, failed) },
});

describe("a session has failed", () => {
  it("from 30 minutes on for which the game server was away for certain", () => {
    expect(verdict(watched([[60, 90]], { signs: CAME }))).toBe("failed");
    // One look less: it may have been 30 minutes, or 15.
    const less = verdict(watched([[60, 85]], { signs: CAME }));
    expect(less).toEqual({ doubts: ["maybe"], away: [25, 35] });
  });

  it("also when they come together from several times", () => {
    const twice = watched([[20, 35], [100, 115]], { signs: CAME }); // prettier-ignore
    expect(verdict(twice)).toBe("failed");
    const less = watched([[20, 35], [100, 110]], { signs: CAME }); // prettier-ignore
    expect(doubts(less)).toEqual(["maybe"]);
  });

  it("when it could not be opened at all, a trial too", () => {
    expect(verdict(watched([[-10, 240]], { signs: NEVER_IN }))).toBe("failed");
    expect(verdict(watched([[-10, 60]], { kind: "trial", signs: NEVER_IN }))).toBe("failed");
  });

  it("not for time before the start or after the end", () => {
    expect(verdict(watched([[-10, 0]], { signs: CAME }))).toBe("fine");
    const early = afterLook({ ...booking(), looks: { at: START - HOUR, up: false, sure: 0, maybe: 0 } }, false, START); // prettier-ignore
    expect(early).toMatchObject({ sure: 0, maybe: 0 });
    const end = START + 4 * HOUR;
    const looks = { at: end - MINUTE, up: false, sure: 0, maybe: 0 };
    expect(afterLook(booking({ looks }), false, end + 5 * MINUTE).sure).toBe(MINUTE);
  });

  it("counts from the booked start for a team that was there early", () => {
    const early = (minute: number) =>
      afterReport(
        // As the game server tells it of a lobby.
        booking({ signs: { ...CAME, ended: false } }),
        ...(["a", { minutes: 0, runs: 0 }, START + minute * MINUTE] as const),
      ).signs!;
    expect(early(-8)).toEqual(early(0));
    expect(early(-8).report).toMatchObject({ at: START, grew: START, begun: false });
    // Away from the start on: as if they had come on time.
    for (const away of [[[0, 25]], [[0, 30]], [[0, 240]]] as [number, number][][]) {
      const [came, onTime] = [-8, 0].map((minute) =>
        verdict(watched(away, { signs: early(minute) })),
      );
      expect(came).toEqual(onTime);
    }
    expect(verdict(watched([[0, 240]], { signs: early(-8) }))).toBe("failed");
  });

  it("not if the team has won, whatever else there was", () => {
    const one = watched([[60, 200]], { signs: { ...CAME, won: true }, played: played(4, 4) });
    expect(verdict(one)).toBe("fine");
  });
});

describe("nothing comes back by itself, and nobody has to look", () => {
  it("when all went well, or nobody came", () => {
    expect(verdict(watched([], { signs: { opened: true } }))).toBe("fine");
    expect(verdict(watched([]))).toBe("fine");
  });

  it("when the team lead has ended it, or a short break did no harm", () => {
    expect(verdict(watched([], { signs: { opened: true, ended: true } }))).toBe("fine");
    expect(verdict(watched([[60, 70]], { signs: CAME }))).toBe("fine");
  });
});

describe("the operator looks at it", () => {
  const away: [number, number][] = [[60, 120]];

  it("not for a gap or a word if it was away for less than 30 minutes at the most", () => {
    const looks = { at: START + 4 * HOUR - MINUTE, up: true, sure: 0, maybe: 29 * MINUTE };
    const both = { gap: true, spoke: true } as const;
    expect(verdict(booking({ looks: { ...looks, ...both }, signs: CAME }))).toBe("fine");
    looks.maybe += MINUTE;
    const more = booking({ looks: { ...looks, ...both }, signs: CAME });
    expect(doubts(more)).toEqual(["maybe", "gap", "spoke"]);
  });

  it("when it was away for long, but something speaks against a failure", () => {
    expect(doubts(watched(away))).toEqual(["unseen"]);
    expect(doubts(watched(away, { signs: { asked: true, opened: true } }))).toEqual(["unseen"]);
    expect(doubts(watched(away, { signs: { ...CAME, ended: true } }))).toEqual(["ended"]);
    expect(verdict(watched(away, { signs: { ...CAME, ended: false } }))).toBe("failed");
  });

  it("when something came back already", () => {
    const one = watched(away, { signs: CAME });
    expect(doubts(one, { money: true, other: false })).toEqual(["money-back"]);
    expect(doubts(one, { money: false, other: true })).toEqual(["given"]);
  });

  it("when our own watch did not run", () => {
    // The gap may have been anything, on both sides of it.
    let one = watched([], {}, 5);
    one = { ...one, looks: { at: START + HOUR, up: true, sure: 0, maybe: 0 } };
    expect(doubts(one)).toEqual(["maybe", "gap"]);
    expect(afterLook(one, true, START + HOUR + 11 * MINUTE).maybe).toBe(0);
    expect(afterLook(one, true, START + HOUR + 11 * MINUTE + 1).maybe).toBeGreaterThan(0);
    // Two looks far apart that found nobody are no proof of what was between them.
    expect(doubts(watched([[0, 240]], { signs: CAME }, 20))).toEqual(["maybe", "gap"]);
    expect(doubts(booking())).toEqual(["unwatched"]);
  });

  /** Looks from the start on, all silent up to `until`; `each`: what else happens after one. */
  const silent = (until: number, each: (one: Booking, minute: number) => Booking, signs = CAME) => {
    let one = booking({ signs });
    for (let minute = 0; minute < 240; minute += 5) {
      const at = START + minute * MINUTE;
      one = each({ ...one, looks: afterLook(one, minute > until, at) }, minute);
    }
    return one;
  };

  it("when the game server spoke to us although it did not answer", () => {
    // Every ten minutes, as it tells how a session is played: what was between was no outage.
    const one = silent(240, (b, minute) => (minute % 10 === 5 ? hearing(b, 0) : b));
    expect(doubts(one)).toContain("spoke");
    // Once is enough, however long it was away before or after.
    const once = silent(200, (b, minute) => (minute === 50 ? hearing(b, 0) : b));
    expect(once.looks!.sure).toBeGreaterThan(3 * HOUR);
    expect(doubts(once)).toEqual(["spoke"]);
    // Nobody looked again after its word.
    const last = silent(240, (b, minute) => (minute === 235 ? hearing(b, 0) : b));
    expect(doubts(last)).toEqual(["spoke"]);
  });

  it("but not if it speaks because it has come back", () => {
    const one = silent(40, (b, minute) => (minute === 40 ? hearing(b, 0) : b));
    expect(one.looks!.sure).toBe(40 * MINUTE);
    expect(verdict(one)).toBe("failed");
  });

  it("when more was played than there was time for beside the outage", () => {
    const signs = { ...CAME, ended: false };
    const at = (minute: number) => START + minute * MINUTE;
    const before = afterReport(booking({ signs }), "a", { minutes: 0, runs: 1 }, START);
    const told = (minutes: number) =>
      afterReport(silent(60, (b, m) => (m === 0 ? { ...b, signs: before.signs! } : b)), "a", { minutes, runs: 1 }, at(240)); // prettier-ignore
    // Away from minute 0 to 60: there was room for 180, and two more for rounding.
    expect(told(182).looks!.sure).toBe(60 * MINUTE);
    expect(verdict(told(182))).toBe("failed");
    expect(doubts(told(183))).toEqual(["spoke"]);
  });

  it("when play had stopped before the outage, and only a page was left open", () => {
    const report = (grew: number) => ({ id: "a", minutes: 40, runs: 1, away: 0, begun: true, at: START + grew * MINUTE, sure: 0, grew: START + grew * MINUTE }); // prettier-ignore
    const signs = (grew: number) => ({ ...CAME, ended: false, report: report(grew) });
    expect(verdict(watched(away, { signs: signs(35) }))).toBe("failed");
    expect(doubts(watched(away, { signs: signs(34) }))).toEqual(["stopped"]);
    // Only the outage before which they had played counts.
    let one = watched([[60, 90]], { signs: signs(50) }); // prettier-ignore
    expect(verdict(one)).toBe("failed");
    one = { ...one, looks: { ...one.looks!, sure: 50 * MINUTE, idle: 21 * MINUTE } };
    expect(doubts(one)).toEqual(["stopped"]);
  });

  describe("but a real outage is not taken for one after play", () => {
    /**
     * Played until `stop` and told every 10 minutes, then as `up` and `skip` say; `calls`: when the
     * game server asks for the session.
     */
    const played = (
      begun: number,
      up: (minute: number) => boolean,
      { skip = [] as number[], calls = [] as number[] } = {},
    ): Booking => {
      let one = booking({ signs: { ...CAME, ended: false } });
      for (let minute = 0; minute < 240; minute++) {
        const now = START + minute * MINUTE;
        const on = up(minute);
        const minutes = Math.max(minute - begun, 0);
        if (on && minute < 58 && minute % 10 === 0)
          one = afterReport(one, "a", { minutes, runs: minute > begun ? 1 : 0 }, now);
        if (calls.includes(minute)) one = hearing(one, now);
        if (minute % 5 === 0 && !skip.includes(minute))
          one = { ...one, looks: afterLook(one, on, now) };
      }
      return one;
    };

    const away = (minute: number) => minute < 58;

    it("in the middle of play", () => {
      expect(verdict(played(0, away))).toBe("failed");
      expect(verdict(played(0, away, { skip: [80] }))).toBe("failed");
    });

    it("but two missed looks of the timer are for the operator, before or during it", () => {
      expect(doubts(played(0, away, { skip: [80, 85] }))).toEqual(["gap"]);
      expect(doubts(played(0, away, { skip: [60, 65] }))).toEqual(["gap"]);
      expect(doubts(played(0, away, { skip: [20, 25] }))).toEqual(["gap"]);
    });

    it("and so is a start of the game server that did not last", () => {
      expect(doubts(played(0, away, { calls: [102] }))).toEqual(["spoke"]);
    });

    it("after a comeback of five minutes", () => {
      const back = (minute: number) => minute < 58 || (minute >= 99 && minute < 104);
      const one = played(0, back, { calls: [99] });
      expect(one.looks!.idle).toBeUndefined();
      expect(verdict(one)).toBe("failed");
    });

    it("in or just after the lobby", () => {
      expect(verdict(played(25, (minute) => minute < 32))).toBe("failed");
      expect(verdict(played(27, (minute) => minute < 27))).toBe("failed");
    });

    it("when a new run has begun after a long break", () => {
      const at = (minute: number) => START + minute * MINUTE;
      const told = (one: Booking, runs: number, minute: number) =>
        afterReport(one, "a", { minutes: 40, runs }, at(minute));
      const one = told(booking({ signs: { ...CAME, ended: false } }), 1, 40);
      expect(told(one, 1, 90).signs!.report!.grew).toBe(at(40));
      expect(told(one, 2, 90).signs!.report!.grew).toBe(at(90));
    });
  });

  describe("play went on while we did not see the game server", () => {
    /** Looks where `look` says so, a report every 10 minutes up to `told`. */
    const seen = (
      told: number,
      look: (minute: number) => boolean | undefined,
      word?: number,
    ): Booking => {
      let one = booking({ signs: { ...CAME, ended: false } });
      for (let minute = 0; minute < 240; minute++) {
        const now = START + minute * MINUTE;
        if (minute % 10 === 2 && minute <= told)
          one = afterReport(hearing(one, now), "a", { minutes: minute, runs: 1 }, now);
        if (minute === word) one = hearing(one, now);
        const up = minute % 5 === 0 ? look(minute) : undefined;
        if (up !== undefined) one = { ...one, looks: afterLook(one, up, now) };
      }
      return one;
    };

    it("and the timer was off meanwhile", () => {
      const silent = (minute: number) => minute >= 125 && minute <= 165;
      const from = (up: boolean) => (minute: number) =>
        minute <= 20 ? up || minute < 15 : minute < 125 ? undefined : !silent(minute);
      for (const up of [true, false]) {
        const one = seen(42, from(up));
        expect(one.looks!.sure).toBeGreaterThanOrEqual(40 * MINUTE);
        expect(doubts(one)).toContain("gap");
      }
    });

    it("and it did not answer once", () => {
      const one = seen(102, () => false, 143);
      expect(doubts(one)).toContain("spoke");
    });
  });

  it("when play had stopped and the game server has lost its counts since", () => {
    const at = (minute: number) => START + minute * MINUTE;
    let one = booking({ signs: { ...CAME, ended: false } });
    one = afterReport(one, "a", { minutes: 40, runs: 1 }, at(40));
    // Started again, with a page left open.
    one = afterReport(one, "b", { minutes: 0, runs: 0 }, at(95));
    expect(one.signs!.report).toMatchObject({ begun: true, grew: at(40) });
    expect(doubts(watched([[100, 160]], { signs: one.signs! }))).toEqual(["stopped"]);
    // They begin once more.
    one = afterReport(one, "b", { minutes: 0, runs: 1 }, at(96));
    expect(verdict(watched([[100, 160]], { signs: one.signs! }))).toBe("failed");
  });

  it("when it comes back in the last minutes: one more look after the end tells", () => {
    const end = START + 4 * HOUR;
    const looks = { at: end - 5 * MINUTE, up: false, sure: 40 * MINUTE, maybe: 40 * MINUTE }; // prettier-ignore
    const one = hearing(booking({ looks, signs: CAME }), end - 1);
    expect(one.looks!.heard).toBe(true);
    expect(isLastLook(one, end - 1)).toBe(false);
    expect(isLastLook(one, end)).toBe(true);
    expect(isLastLook(one, end + 6 * MINUTE + 1)).toBe(false);
    const back = { ...one, looks: afterLook(one, true, end) };
    expect(isLastLook(back, end + 1)).toBe(false);
    expect(verdict(back)).toBe("failed");
    // Still no answer although it spoke: it was there all the time.
    expect(doubts({ ...one, looks: afterLook(one, false, end) })).toEqual(["spoke"]);
    // What it says after the end is no sign for the time before.
    const late = booking({ looks, signs: CAME });
    expect(hearing(late, end)).toBe(late);
  });

  it("when an old game server does not tell whether the lead ended it", () => {
    const signs = { ...CAME };
    expect(doubts(watched(away, { signs, played: played(4, 0) }))).toEqual(["unknown-end"]);
    const known = { ...CAME, ended: false };
    expect(verdict(watched(away, { signs: known, played: played(4, 0) }))).toBe("failed");
  });

  it("when somebody came and it never opened, though the server was there", () => {
    expect(doubts(watched([], { signs: { asked: true } }))).toEqual(["not-opened"]);
    expect(verdict(watched([], { signs: { asked: true, opened: true } }))).toBe("fine");
  });

  it("when the game failed for half of the people: what players say gives nothing back", () => {
    const signs = { opened: true as const };
    expect(verdict(watched([], { signs, played: played(5, 2) }))).toBe("fine");
    const half = verdict(watched([], { signs, played: played(4, 2) }));
    expect(half).toEqual({ doubts: ["game-failed"], hit: [2, 4] });
    expect(doubts(watched([], { signs, played: played(4, 4) }))).toEqual(["game-failed"]);
  });
});

describe("it is judged", () => {
  const end = START + 4 * HOUR;
  const looks = { at: end - MINUTE, up: true, sure: 0, maybe: 0 };

  it("once, half an hour after its end, and only if it was booked", () => {
    expect(isToJudge(booking({ looks }), end + SETTLE_MS - 1, START)).toBe(false);
    expect(isToJudge(booking({ looks }), end + SETTLE_MS, START)).toBe(true);
    expect(isToJudge(booking({ looks, judged: { at: end } }), end + SETTLE_MS, START)).toBe(false);
    for (const state of ["requested", "awaiting-payment", "declined", "cancelled", "lapsed", "failed"] as const)
      expect(isToJudge(booking({ looks, state }), end + SETTLE_MS, START)).toBe(false); // prettier-ignore
  });

  it("however late we are, but not if it was over before we first watched", () => {
    expect(isToJudge(booking(), end + 30 * DAY, end - 1)).toBe(true);
    expect(isToJudge(booking(), end + 30 * DAY, end)).toBe(false);
  });
});
