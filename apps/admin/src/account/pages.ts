/**
 * The screens of the booking area, for the account page and the app: your bookings, one of them, the
 * past ones and so on. They always stand in the Crypt, and nothing on them controls a session that
 * runs; the way to that is a page of its own. No word about money is written here (D16).
 */
import { box, element, line, setRoom } from "../look";
import { goTo } from "../route";
import type { Booking } from "./api";
import { NO_RESULT, RESULT_NOTE, bestSoFar, resultRows, resultShort, type Row } from "./results";
import { bookingName, isLive, isOpen, isRunning, stateName, timeRange } from "./words";

/** A screen is a section with its name in `data-screen`; "booking/ab12" is the screen "booking" of "ab12". */
export function openScreen(screen: string): { name: string; id: string } {
  const [asked = "", id = ""] = screen.split("/");
  const sections = [...document.querySelectorAll<HTMLElement>("[data-screen]")];
  const name = sections.some(({ dataset }) => dataset.screen === asked) ? asked : "";
  for (const section of sections) section.hidden = section.dataset.screen !== name;
  setRoom("crypt", name !== "");
  return { name, id };
}

/** Buttons with `data-to` lead to that screen. */
export function wireWays(): void {
  for (const way of document.querySelectorAll<HTMLButtonElement>("button[data-to]")) {
    way.onclick = () => goTo(way.dataset.to!);
  }
}

export const inOrder = (bookings: readonly Booking[]): { live: Booking[]; past: Booking[] } => ({
  // The one that runs or can be joined first, then what is to come.
  live: [
    ...bookings.filter((b) => isLive(b) && isOpen(b)),
    ...bookings.filter((b) => isLive(b) && !isOpen(b)),
  ],
  past: bookings.filter((b) => !isLive(b)).reverse(),
});

/** When, what, what became of it and what comes next. */
export function aboutBooking(booking: Booking, further: readonly string[]): HTMLElement[] {
  return [
    element("h2", timeRange(booking)),
    element("p", bookingName(booking)),
    element("p", stateName(booking), "state"),
    ...further.filter(Boolean).map((text) => element("p", text)),
  ];
}

/** The bookings whose "Read more" is open: they stay so when the page is drawn again. */
const opened = new Set<string>();

/** What not everybody has to read, closed until somebody asks for it. */
export function readMore(lines: readonly string[], id: string): HTMLElement[] {
  if (lines.length === 0) return [];
  const more = element("details", "", "more");
  more.open = opened.has(id);
  more.ontoggle = () => void (more.open ? opened.add(id) : opened.delete(id));
  const head = element("summary", "Read more");
  head.dataset.key = `more:${id}`;
  more.append(head, ...lines.map((text) => element("p", text)));
  return [more];
}

function factsOf(rows: readonly Row[]): HTMLElement {
  const list = element("dl", "", "facts");
  for (const [name, value] of rows) {
    list.append(box("", element("dt", name), element("dd", value)));
  }
  return list;
}

/** How far the team got; nothing where that is not known here, or it has not taken place. */
export function resultOf({ result }: Booking): HTMLElement[] {
  if (result === undefined) return [];
  const about = result
    ? [factsOf(resultRows(result)), element("p", RESULT_NOTE, "about")]
    : [element("p", NO_RESULT)];
  return [box("panel", element("h2", "How far your team got"), ...about)];
}

/** The screen of what is past: the best of it, and a line for each. */
export function showPast(past: readonly Booking[]): void {
  const best = bestSoFar(past);
  const panel = document.getElementById("best")!;
  panel.hidden = !best;
  panel.replaceChildren(
    ...(best
      ? [element("h2", "Your best so far"), factsOf(best.rows), element("p", best.note, "about")]
      : []),
  );
  document.getElementById("past")!.replaceChildren(
    ...past.map((booking) => {
      const item = element("li");
      item.append(shortBooking(booking));
      return item;
    }),
  );
}

/** A booking in one line, which leads to all about it. */
export function shortBooking(booking: Booking): HTMLButtonElement {
  const pictures = booking.pictures?.list.length ?? 0;
  const seen =
    pictures > 0 && !isLive(booking) ? (pictures === 1 ? "1 picture" : `${pictures} pictures`) : "";
  const to = `booking/${booking.id}`;
  const node = line(
    isLive(booking) ? "book" : "frame",
    timeRange(booking),
    [stateName(booking), resultShort(booking), seen].filter(Boolean).join(" · "),
    () => goTo(to),
    "further",
  );
  node.dataset.key = to;
  return node;
}

/** The first one with all that is done with it often, the others in a line each. */
export function homeRows(
  live: readonly Booking[],
  first: (booking: Booking) => HTMLElement[],
): HTMLLIElement[] {
  return live.map((booking, at) => {
    const item = element("li", "", booking.state);
    if (at > 0) {
      item.append(shortBooking(booking));
      return item;
    }
    item.classList.add("panel");
    const more = line(
      "book",
      "All about this booking",
      isRunning(booking) ? "History and pictures" : "History, change and cancel",
      () => goTo(`booking/${booking.id}`),
      "further",
    );
    more.dataset.key = `more:${booking.id}`;
    item.append(...first(booking), more);
    return item;
  });
}
