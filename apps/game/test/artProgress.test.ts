import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ArtProgress, readSizes } from "../src/artProgress";
import { OPENING } from "../src/loadingWords";

const A = "assets/atlas/a.webp";
const B = "assets/atlas/b.webp";

describe("how much of the art is here", () => {
  const sizes = readSizes("atlas/a.webp:300 atlas/b.webp:100");

  it("counts bytes, not files", () => {
    const art = new ArtProgress(sizes);
    expect(art.share).toBe(0);
    art.add(A);
    art.add(B);
    art.done(B);
    expect(art.share).toBe(0.25);
    art.got(A, 150);
    expect(art.share).toBe(0.625);
    art.done(A);
    expect(art.share).toBe(1);
  });

  it("never goes back or beyond the end, whatever a browser counts", () => {
    const art = new ArtProgress(sizes);
    art.add(A);
    art.got(A, 200);
    art.got(A, 50);
    expect(art.share).toBeCloseTo(2 / 3);
    art.got(A, 900);
    expect(art.share).toBe(1);
  });

  it("does without the sizes, and ignores what it does not know", () => {
    const art = new ArtProgress(readSizes(""));
    art.add(A);
    art.add(B);
    art.got("elsewhere", 5);
    art.done(A);
    expect(art.share).toBe(0.5);
  });
});

it("says in the page itself what the script says first, so that nothing jumps", () => {
  const page = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const [, screen = ""] = /<section id="loading"([\s\S]*?)<\/section>/.exec(page)!;
  expect(screen).toContain(`<h1>${OPENING.title}</h1>`);
  expect(screen).toContain(`<p class="what">${OPENING.text}</p>`);
  // Up before any script runs.
  expect(screen.slice(0, screen.indexOf(">"))).not.toContain("hidden");
});
