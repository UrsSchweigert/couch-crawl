# Holiday surprises (#44)

Around a holiday each dungeon floor has one small festive thing to find, by a wall, mostly near a corner. When a hero walks up to it there is a small sparkle and a soft chime. It does nothing else: the simulation does not know of it.

## What there is

| Occasion | Id | Surprise |
| --- | --- | --- |
| New Year | `newyear` | An open blue tray of spent rockets; one still goes off |
| Lunar New Year | `lunarnewyear` | Two red paper lanterns, a cloth puppet dragon asleep below them |
| Valentine's Day | `valentine` | "M + P" in a heart, scratched on a wall by two mudlings |
| Carnival | `carnival` | A brazier wearing a feathered mask, with streamers |
| Holi | `holi` | Burst pots of coloured powder, footprints leading away |
| Ramadan and Eid al-Fitr | `ramadan` | A lit fanous lantern, a plate of dates, a cup |
| Passover | `passover` | A laid table; three chairs are taken, one is free |
| Easter | `easter` | Painted eggs in a nest among mushrooms |
| Vesak | `vesak` | Lotus lamps afloat on a puddle |
| Eid al-Adha | `eidaladha` | A wrapped gift box and a tray of sweets |
| Pride | `pride` | The dungeon's banner in six colours, in place of a red one |
| Mid-Autumn | `midautumn` | Mooncakes under a paper rabbit lantern |
| Rosh Hashanah | `roshhashanah` | A bowl of apples and a jar of honey |
| Harvest festivals | `harvest` | Pumpkins and sheaves |
| Halloween | `halloween` | A carved turnip lantern that blinks |
| Diwali | `diwali` | Clay lamps around a floor pattern |
| Hanukkah | `hanukkah` | Doughnuts and a plain wooden top that spins when somebody is near |
| Christmas | `christmas` | A crooked little fir with one present |

## Rules

- Only festive everyday things: food, lights, ornaments. No sacred symbols, writing or figures: no crescent on the lantern, no star on the fir, no letters on the top. Nothing breakable, and nothing that looks like a barrel, a crate, a find or a trap.
- From 14 days before the day to 14 days after it. Ramadan: from two weeks before it begins to two weeks after Eid. Pride is the whole of June with two weeks either way.
- When it is the time of several, the floors take them in turn, beginning with floor 1, in the order of the table. The yard (floor 0) has none.
- **Quiet days.** No surprise is made for a day of fasting or mourning, and on these days nothing is shown at all: Ash Wednesday, Good Friday, Yom Kippur, Yom HaShoah, Tisha B'Av, Ashura, 27 January and 11 November. Ramadan itself is in the table, so it stays. National days of remembrance are not covered; the team lead can switch the decorations off.
- The team lead switches them off and on with "Small holiday decorations in the dungeon" in the admin controls. It works at once, in a pause too.

## How it works

- `packages/protocol/src/holidays.ts` holds the calendar. It is given a day as text and reads no clock; `packages/sim` has nothing to do with it.
- Online the server decides, by its date in UTC, and sends the holiday with the `floor` message, so all players see the same. A floor keeps its surprise over midnight. Because the date is UTC, a quiet day begins and ends some hours off for teams far from Europe. Local play uses the computer's date.
- `apps/game/src/surprise.ts` finds the place from the floor's seed: at the visible face of a wall, with 4 cells of open floor before it, at least 3 cells from barrels, chests and traps, 4 from doors, 5 from stairs, 2 from the arena of a boss. In the last hall that is the strip outside the arena.
- `apps/game/src/holidayView.ts` draws it. Each hero is greeted when it comes, and again after it has been away; heroes who come together share one sparkle.
- The art is one small page for each occasion (`fest-<id>`, at most 20 kB and 0.8 MiB of graphics memory), loaded only while it is on the floor. Builders: `tools/blender/holidays.py`. The chime is made in code (`surprise` in `soundSynth.ts`).

**To try one:** `?floor=1&day=2027-02-06` on the dev server, also with `&online` (the game server needs `DEV_FLOORS=1`, as `npm run dev` sets it). Or see `gallery.html`, "Places".

## Dates

The tables cover 2026 to 2032 whole. After 2032 only the fixed days go on: **extend the tables before the end of 2032.** Fixed: New Year 1 January, Valentine's 14 February, harvest 4 October, Halloween 31 October, Christmas 25 December. Festivals that begin in the evening stand under the day after.

| | 2026 | 2027 | 2028 | 2029 | 2030 | 2031 | 2032 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Lunar New Year | 17 Feb | 6 Feb | 26 Jan | 13 Feb | 3 Feb | 23 Jan | 11 Feb |
| Holi | 4 Mar | 22 Mar | 11 Mar | 1 Mar | 20 Mar | 9 Mar | 27 Mar |
| Ramadan begins | 18 Feb | 8 Feb | 28 Jan | 16 Jan | 5 Jan, 26 Dec | 16 Dec | 4 Dec |
| Eid al-Fitr | 20 Mar | 9 Mar | 26 Feb | 14 Feb | 4 Feb | 24 Jan | 14 Jan |
| Passover | 2 Apr | 22 Apr | 11 Apr | 31 Mar | 18 Apr | 8 Apr | 27 Mar |
| Easter | 5 Apr | 28 Mar | 16 Apr | 1 Apr | 21 Apr | 13 Apr | 28 Mar |
| Vesak | 1 May | 20 May | 8 May | 27 May | 17 May | 7 May | 25 May |
| Eid al-Adha | 27 May | 16 May | 5 May | 24 Apr | 13 Apr | 2 Apr | 22 Mar |
| Mid-Autumn | 25 Sep | 15 Sep | 3 Oct | 22 Sep | 12 Sep | 1 Oct | 19 Sep |
| Rosh Hashanah | 12 Sep | 2 Oct | 21 Sep | 10 Sep | 28 Sep | 18 Sep | 6 Sep |
| Diwali | 8 Nov | 29 Oct | 17 Oct | 5 Nov | 26 Oct | 14 Nov | 2 Nov |
| Hanukkah | 5 Dec | 25 Dec | 13 Dec | 2 Dec | 21 Dec | 10 Dec | 28 Nov |

Carnival is Shrove Tuesday, 47 days before Easter. How sure the dates are, checked on 2026-12-22:

| Dates | Source | Sure? |
| --- | --- | --- |
| Lunar New Year, Mid-Autumn | Conversion tables of the Hong Kong Observatory | Yes |
| Passover, Rosh Hashanah, Hanukkah and the Jewish quiet days | Hebcal; agrees with the ICU calendar library | Yes |
| Easter, and Carnival, Ash Wednesday and Good Friday from it | Computed by the Gregorian rule | Not compared with a published table |
| Ramadan, both Eids | ICU's Umm al-Qura calendar; 2027 to early 2032 agree with hijri-calendars.com | Forecast: the sighting of the moon can move them by a day. 2026 and the end of 2032 from ICU alone |
| Ashura | ICU's Umm al-Qura calendar | Forecast, one source |
| Holi, Diwali | timeanddate.com for 2026 to 2031; 2032 from calendardate.com | 2032 weaker; regions differ by a day |
| Vesak | First full moon in May: timeanddate.com (India) for 2026 and 2027, lesser sites and an own moon calculation for 2028 to 2031, the calculation alone for 2032 | Weakest; countries differ, some by a month |

A day more or less does not matter to a window of four weeks. It does to the quiet days: Ashura may be off by one.
