/**
 * The asset gallery: every sprite, animation, sound and music track, for the owner to look over.
 * Everything is read from the files and lists the game uses, so new assets appear by themselves.
 */
import "@couch-crawl/admin/theme.css";
import "./gallery.css";
import { PLAYER_COLORS } from "@couch-crawl/protocol";
import files from "virtual:gallery-files";
import { CLIPS } from "../anim";
import { BOSS_LOOKS } from "../bossArt";
import { iconImage } from "../effectsIcons";
import { SPRITES } from "../effectsParticles";
import { CELL, TEXTURE, makeTexture } from "../effectsTexture";
import { ICONS } from "../hudState";
import { HOLIDAY_PAGE, STAFF_PAGE } from "../pages";
import { colorName, cssColor } from "../playerColors";
import { music, recorded, synthesised } from "./audio";
import { el } from "./dom";
import {
  bounds,
  groupFigures,
  listAtlas,
  type AtlasFrame,
  type Figure,
  type Place,
} from "./listing";
import { stage, view } from "./sprites";

/** The game's own theme art, as it is. */
const themeArt = import.meta.glob<string>("../theme/*.svg", {
  eager: true,
  query: "?url",
  import: "default",
});

const PLACE_NAMES: Readonly<Record<string, string>> = {
  atlas: "What every floor uses",
  crypt: "Crypt",
  surface: "Surface",
  moss: "Mossworks",
  ice: "Ice house",
  final: "Last hall",
  quests: "Quests",
};
const placeName = (page: string): string =>
  page.startsWith(HOLIDAY_PAGE)
    ? `Holiday: ${page.slice(HOLIDAY_PAGE.length)}`
    : page.startsWith(STAFF_PAGE)
      ? `The King's Staff, floor ${page.slice(STAFF_PAGE.length)}`
      : (PLACE_NAMES[page] ?? page);

const main = document.querySelector("main")!;
const nav = document.querySelector("nav")!;

function section(id: string, title: string): HTMLElement {
  const body = el("section", { id }, el("h2", { textContent: title }));
  main.append(body);
  nav.append(el("a", { href: `#${id}`, textContent: title }));
  return body;
}

function figureCard(figure: Figure): HTMLElement {
  // One size for all clips, so that they are shown at one scale.
  const box = bounds(figure.clips.flatMap((clip) => clip.directions.flat()));
  return el(
    "article",
    {},
    el("h3", { textContent: figure.name }),
    ...figure.clips.map((clip) =>
      el(
        "figure",
        {},
        el("figcaption", {
          textContent: `${clip.name}: ${clip.directions[0]?.length ?? 0} frames, ${clip.directions.length} directions`,
        }),
        stage(clip.directions, clip.name, true, box),
      ),
    ),
  );
}

function placeCard({ page, pieces }: Place): HTMLElement {
  return el(
    "article",
    {},
    el("h3", { textContent: placeName(page) }),
    el(
      "div",
      { className: "pieces" },
      ...pieces.map(({ name, pictures, moving }) =>
        el(
          "figure",
          {},
          el("figcaption", { textContent: name }),
          moving
            ? stage([pictures], name, true)
            : el(
                "div",
                { className: "variants" },
                ...pictures.map((picture) => stage([[picture]], name, false)),
              ),
        ),
      ),
    ),
  );
}

/** The particle pieces are painted by the game's code, into a stand-in for its texture. */
function particles(): HTMLElement {
  const canvas = el("canvas", { width: CELL * SPRITES.length, height: CELL });
  const texture = { context: canvas.getContext("2d")!, add: () => {}, refresh: () => {} };
  makeTexture({
    textures: { exists: (key: string) => key !== TEXTURE, createCanvas: () => texture },
  } as unknown as Parameters<typeof makeTexture>[0]);
  canvas.style.width = `${canvas.width * 2}px`;
  return el(
    "figure",
    {},
    el("figcaption", { textContent: `Particle pieces: ${SPRITES.join(", ")}` }),
    canvas,
  );
}

function effects(body: HTMLElement): void {
  body.append(
    el("h3", { textContent: "Skill icons" }),
    el(
      "div",
      { className: "pieces" },
      ...ICONS.map((name) =>
        el("figure", {}, el("figcaption", { textContent: name }), iconImage(name)),
      ),
    ),
    el("h3", { textContent: "Effects" }),
    particles(),
    el("p", {
      textContent:
        "Effects that the game draws while it runs (arrows, lightning, the healing circle, the snare net, bursts, floor marks) are not played here: see them in the game.",
    }),
    el("h3", { textContent: "Frames and surfaces of the pages" }),
    el(
      "div",
      { className: "pieces" },
      ...Object.entries(themeArt).map(([path, url]) =>
        el(
          "figure",
          {},
          el("figcaption", { textContent: path.replace(/^.*\/|\.svg$/g, "") }),
          el("img", { src: url, alt: "", loading: "lazy", className: "theme" }),
        ),
      ),
    ),
  );
}

async function framesOf(page: string): Promise<[string, Record<string, AtlasFrame>]> {
  const response = await fetch(`assets/atlas/${page}.json`);
  if (!response.ok) throw new Error(`${response.status} for page ${page}`);
  return [page, ((await response.json()) as { frames: Record<string, AtlasFrame> }).frames];
}

function options(): void {
  const color = document.querySelector<HTMLSelectElement>("#color")!;
  PLAYER_COLORS.forEach((value, i) =>
    color.append(el("option", { value: cssColor(value), textContent: colorName(i) })),
  );
  view.color = color.value;
  color.onchange = () => void (view.color = color.value);
  const pause = document.querySelector<HTMLInputElement>("#pause")!;
  pause.onchange = () => void (view.paused = pause.checked);
  const speed = document.querySelector<HTMLSelectElement>("#speed")!;
  speed.onchange = () => void (view.speed = Number(speed.value));
}

async function show(): Promise<void> {
  options();
  const loading = el("p", { textContent: "Loading the lists..." });
  main.append(loading);
  const pages = new Map(await Promise.all(files.atlas.map(framesOf)));
  loading.remove();
  const { figures, places } = listAtlas(pages);
  const groups = groupFigures(
    figures,
    Object.values(BOSS_LOOKS).map((look) => look.figure),
    [...Object.keys(CLIPS), ...Object.values(BOSS_LOOKS).map((look) => look.figure)],
  );
  section("heroes", "Heroes").append(...groups.heroes.map(figureCard));
  section("fiends", "Fiends").append(...groups.fiends.map(figureCard));
  section("bosses", "Bosses").append(...groups.bosses.map(figureCard));
  section("places", "Places").append(...places.map(placeCard));
  effects(section("effects", "Effects and icons"));
  const sounds = section("sounds", "Sounds");
  sounds.append(
    el("h3", { textContent: "Recorded" }),
    recorded(files.sfx),
    el("h3", { textContent: "Made in code" }),
    synthesised(),
  );
  section("music", "Music").append(music(files.music));
  // A link to a section was followed before the section was there.
  if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
}

show().catch((error: unknown) => main.append(el("p", { textContent: String(error) })));
