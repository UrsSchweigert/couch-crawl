/**
 * Small charts for the reports, drawn as SVG. A table with the same numbers always stands beside
 * them; the tooltip only helps to read. Colours are classes, so that print has its own.
 */
import { element } from "../account/ui";

const NS = "http://www.w3.org/2000/svg";

function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attributes: Record<string, string | number>,
  text = "",
): SVGElementTagNameMap[K] {
  const node = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  if (text) node.textContent = text;
  return node;
}

export interface Series {
  name: string;
  /** The colour goes with what it is, never with its place: 1, 2 or 3. */
  color: 1 | 2 | 3;
  values: number[];
}

export interface ColumnChart {
  title: string;
  labels: string[];
  series: Series[];
  /** Writes a value. */
  show: (value: number) => string;
  /** The column that the page is about; the others step back. */
  chosen?: number | undefined;
  /** Instead of a chart without a column. */
  empty: string;
}

/** Clean steps for the axis: 1, 2 or 5 times a power of ten, whole numbers only. */
export function ticksFor(most: number): number[] {
  const rough = Math.max(most, 1) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(
    [1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough)!,
    1,
  );
  const count = Math.ceil(Math.max(most, 1) / step);
  return Array.from({ length: count + 1 }, (_, index) => index * step);
}

const WIDTH = 560;
const LEFT = 52;
const TOP = 12;
const PLOT = 180;
const BASE = TOP + PLOT;
const GAP = 2;

/** A column with its upper corners rounded. */
function columnPath(x: number, y: number, width: number, height: number, round: boolean): string {
  const r = round ? Math.min(4, height, width / 2) : 0;
  return (
    `M${x} ${y + height}V${y + r}Q${x} ${y} ${x + r} ${y}` +
    `H${x + width - r}Q${x + width} ${y} ${x + width} ${y + r}V${y + height}Z`
  );
}

/** What stands under the pointer, one for the page. */
function tooltip(): HTMLElement {
  const there = document.getElementById("tip");
  if (there) return there;
  const tip = element("div");
  tip.id = "tip";
  tip.hidden = true;
  tip.setAttribute("aria-hidden", "true");
  document.body.append(tip);
  return tip;
}

export const hideTip = (): void => void (tooltip().hidden = true);

/** Columns, stacked if there are several series. */
export function columnChart(chart: ColumnChart): HTMLElement {
  const { title, labels, series, show, chosen, empty } = chart;
  const figure = element("figure", "", "chart");
  figure.append(element("figcaption", title));
  const sums = labels.map((_, i) => series.reduce((sum, { values }) => sum + values[i]!, 0));
  const most = Math.max(...sums);
  if (most <= 0) {
    figure.append(element("p", empty, "none-yet"));
    return figure;
  }
  if (series.length > 1) {
    const legend = element("ul", "", "legend");
    for (const { name, color } of series) {
      const item = element("li", name);
      item.prepend(element("i", "", `s${color}`));
      legend.append(item);
    }
    figure.append(legend);
  }
  const box = `0 0 ${WIDTH} ${BASE + 26}`;
  const drawing = svg("svg", {
    viewBox: box,
    role: "img",
    "aria-label": `${title}, as in the table`,
  });
  const ticks = ticksFor(most);
  const top = ticks.at(-1)!;
  const height = (value: number): number => (value / top) * PLOT;
  for (const tick of ticks) {
    const y = BASE - height(tick);
    drawing.append(
      svg("line", { x1: LEFT, x2: WIDTH, y1: y, y2: y, class: tick === 0 ? "base" : "grid" }),
      svg("text", { x: LEFT - 8, y: y + 4, class: "tick end" }, tick.toLocaleString("en-GB")),
    );
  }
  const slot = (WIDTH - LEFT) / labels.length;
  const width = Math.min(24, slot * 0.6);
  const tip = tooltip();
  labels.forEach((label, i) => {
    const middle = LEFT + slot * (i + 0.5);
    const quiet = chosen !== undefined && chosen !== i;
    const column = svg("g", { class: quiet ? "column quiet" : "column" });
    // The whole slot answers to the pointer, not only what is painted.
    column.append(
      svg("rect", { x: middle - slot / 2, y: TOP, width: slot, height: PLOT, class: "hit" }),
    );
    let y = BASE;
    const drawn = series.filter(({ values }) => values[i]! > 0);
    drawn.forEach(({ values, color }, index) => {
      const last = index === drawn.length - 1;
      const full = height(values[i]!);
      const tall = Math.max(full - (last ? 0 : GAP), 1);
      y -= full;
      const d = columnPath(middle - width / 2, y + (full - tall), width, tall, last);
      column.append(svg("path", { d, class: `s${color}` }));
    });
    // One number: that of the highest column, or of the chosen one.
    const named = chosen === undefined ? sums.indexOf(most) === i : chosen === i;
    if (named && sums[i]! > 0) {
      const above = Math.max(y - 5, 10);
      column.append(svg("text", { x: middle, y: above, class: "value" }, show(sums[i]!)));
    }
    column.append(svg("text", { x: middle, y: BASE + 18, class: "tick" }, label));
    column.onpointermove = (event) => {
      const lines = series.map(({ name, color, values }) => {
        const line = element("p", "");
        line.append(element("i", "", `s${color}`), element("b", show(values[i]!)), ` ${name}`);
        return line;
      });
      tip.replaceChildren(element("p", label), ...lines);
      tip.hidden = false;
      const room = innerWidth - tip.offsetWidth - 8;
      tip.style.left = `${Math.min(event.clientX + 14, room)}px`;
      tip.style.top = `${event.clientY + 14}px`;
    };
    column.onpointerleave = hideTip;
    drawing.append(column);
  });
  figure.append(drawing);
  return figure;
}

/** A value against a limit. */
export function meter(
  { title, value, limit, says }: { title: string; value: number; limit: number; says: string },
  show: (value: number) => string,
): HTMLElement {
  const share = value / limit;
  const state = share >= 1 ? "over" : share >= 0.8 ? "near" : "";
  const node = element("div", "", `meter ${state}`);
  const line = element("p", "", "of");
  const percent = `${Math.floor(share * 100)}%`;
  line.append(element("b", show(value)), ` of ${show(limit)}, ${percent}`);
  if (state)
    line.append(element("strong", state === "over" ? "▲ Above the limit" : "▲ Near the limit"));
  const track = element("div", "", "track");
  const fill = element("div", "", "fill");
  fill.style.width = `${Math.min(Math.max(share, 0), 1) * 100}%`;
  track.append(fill);
  track.setAttribute("role", "img");
  track.setAttribute("aria-label", `${percent} of the limit`);
  node.append(element("h4", title), line, track, element("p", says, "about"));
  return node;
}
