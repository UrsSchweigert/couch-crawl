/// <reference types="node" />
/**
 * Candidates for the fiend sounds, ability icons and music loops from fal.ai, as listed in `prompts.json`.
 *
 *   npx tsx tools/fal/generate.ts <output-dir> [--dry-run] [--only=sounds|icons|music] [--match=<part of a file name>] [--direct]
 *
 * `--direct` waits for each answer at fal.run instead of asking the queue, for a computer that
 * reaches only that host; a call whose answer is lost is then paid and not fetched. Sounds and music only.
 *
 * Reads FAL_KEY from the environment. A file that is there is not asked for again, and a
 * request that was sent but not fetched is fetched, not sent (and paid) a second time.
 * To redo one candidate, delete its file.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import prompts from "./prompts.json" with { type: "json" };

/** Hard ceiling on paid submissions per output directory, over all runs. */
const MAX_CALLS = 260;
const QUEUE = "https://queue.fal.run/";
const DIRECT = "https://fal.run/";
const POLL_MS = 2000;
const TIMEOUT_MS = 10 * 60 * 1000;

interface Job {
  kind: "sounds" | "icons" | "music";
  file: string;
  model: string;
  input: Record<string, unknown>;
  usd: number;
}

interface Pending {
  status_url: string;
  response_url: string;
}

function jobs(): Job[] {
  const { sounds, icons, music } = prompts;
  const list: Job[] = [];
  for (const clip of sounds.clips) {
    const variants = ("variants" in clip ? clip.variants : undefined) ?? sounds.variants;
    for (let v = 1; v <= variants; v++) {
      list.push({
        kind: "sounds",
        file: `sounds/${clip.name}-${v}.mp3`,
        model: sounds.model,
        input: {
          // A clip may bring its own style: the shared one is written for the fiends.
          text: `${clip.prompt} ${"style" in clip ? clip.style : sounds.style}`,
          duration_seconds: clip.seconds,
          prompt_influence: sounds.promptInfluence,
          output_format: sounds.outputFormat,
        },
        usd: clip.seconds * sounds.usdPerSecond,
      });
    }
  }
  for (const clip of icons.clips) {
    for (let v = 1; v <= icons.candidates; v++) {
      list.push({
        kind: "icons",
        file: `icons/${clip.name}-${v}.png`,
        model: icons.model,
        input: {
          prompt: `${clip.prompt} ${icons.style}`,
          negative_prompt: icons.negative,
          aspect_ratio: "1:1",
          rendering_speed: icons.renderingSpeed,
          enable_prompt_expansion: false,
          num_images: 1,
        },
        usd: icons.usdPerImage,
      });
    }
  }
  for (const clip of music.clips) {
    for (let v = 1; v <= music.candidates; v++) {
      list.push({
        kind: "music",
        file: `music/${clip.name}-${v}.wav`,
        model: music.model,
        input: {
          prompt: clip.prompt,
          negative_prompt: music.negative,
          duration: clip.seconds,
          output_format: "wav",
        },
        usd: music.usdPerClip,
      });
    }
  }
  return list;
}

class Fatal extends Error {}

function writeAtomic(path: string, data: string | Uint8Array): void {
  writeFileSync(`${path}.part`, data);
  renameSync(`${path}.part`, path);
}

/** A request to the queue. The key goes nowhere else. */
async function queue(url: string, key: string, body?: unknown): Promise<Response> {
  if (!url.startsWith(QUEUE) && !url.startsWith(DIRECT))
    throw new Fatal("refusing to send the key to another host");
  const response = await fetch(url, {
    method: body === undefined ? "GET" : "POST",
    headers: { Authorization: `Key ${key}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "error",
    signal: AbortSignal.timeout(url.startsWith(DIRECT) ? 280_000 : 60_000),
  });
  if ([401, 402, 403].includes(response.status)) {
    throw new Fatal(`fal.ai refused the key or the account (HTTP ${response.status})`);
  }
  return response;
}

async function failure(what: string, response: Response): Promise<Error> {
  return new Error(`${what}: HTTP ${response.status} ${(await response.text()).slice(0, 300)}`);
}

function countCall(dir: string): void {
  const path = join(dir, "calls.json");
  const made = existsSync(path)
    ? (JSON.parse(readFileSync(path, "utf8")) as { calls: number }).calls
    : 0;
  if (!Number.isInteger(made) || made >= MAX_CALLS) {
    throw new Fatal(`ceiling of ${MAX_CALLS} paid calls reached (see ${path})`);
  }
  // Counted before sending, so a lost answer counts too.
  writeAtomic(path, JSON.stringify({ calls: made + 1 }));
}

async function save(job: Job, result: Response, target: string): Promise<void> {
  const output = (await result.json()) as { audio?: { url: string }; images?: { url: string }[] };
  const url = job.kind === "icons" ? output.images?.[0]?.url : output.audio?.url;
  if (!url?.startsWith("https://")) throw new Error("no file in the result");
  // Kept until the file is here: it can still be fetched by hand.
  writeAtomic(`${target}.url`, url);
  const file = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!file.ok) throw new Error(`download: HTTP ${file.status}`);
  writeAtomic(target, new Uint8Array(await file.arrayBuffer()));
  rmSync(`${target}.url`);
}

async function runDirect(job: Job, dir: string, key: string): Promise<void> {
  countCall(dir);
  const result = await queue(DIRECT + job.model, key, job.input);
  if (!result.ok) throw await failure("call", result);
  await save(job, result, join(dir, job.file));
}

async function run(job: Job, dir: string, key: string): Promise<void> {
  const target = join(dir, job.file);
  const note = `${target}.request.json`;
  let pending: Pending;
  if (existsSync(note)) {
    pending = JSON.parse(readFileSync(note, "utf8")) as Pending;
  } else {
    countCall(dir);
    const sent = await queue(QUEUE + job.model, key, job.input);
    if (!sent.ok) throw await failure("submit", sent);
    pending = (await sent.json()) as Pending;
    writeAtomic(note, JSON.stringify(pending));
  }

  const deadline = Date.now() + TIMEOUT_MS;
  for (;;) {
    const poll = await queue(pending.status_url, key);
    if (!poll.ok) throw await failure("status", poll);
    if (((await poll.json()) as { status: string }).status === "COMPLETED") break;
    if (Date.now() > deadline) throw new Error("timed out; run again to fetch it");
    await new Promise((done) => setTimeout(done, POLL_MS));
  }

  const result = await queue(pending.response_url, key);
  if (!result.ok) {
    // A rejected request will not get better: forget it, so the next run sends a new one.
    if (result.status < 500) rmSync(note);
    throw await failure("result", result);
  }
  await save(job, result, target);
  rmSync(note);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const flags = args.filter((a) => a.startsWith("--"));
  const paths = args.filter((a) => !a.startsWith("--"));
  const known = ["--dry-run", "--only=sounds", "--only=icons", "--only=music", "--direct"];
  const match = flags.find((f) => f.startsWith("--match="))?.slice(8);
  if (paths.length !== 1 || flags.some((f) => !known.includes(f) && !f.startsWith("--match="))) {
    throw new Fatal(
      "usage: tsx tools/fal/generate.ts <output-dir> [--dry-run] [--only=...] [--match=...] [--direct]",
    );
  }
  const dir = resolve(paths[0]!);
  const only = flags.find((f) => f.startsWith("--only="))?.slice(7);
  // Anything else has not been tried: it might be paid for and then given up on.
  if (flags.includes("--direct") && only !== "sounds" && only !== "music") {
    throw new Fatal("--direct goes with --only=sounds or --only=music");
  }
  const todo = jobs().filter(
    (j) =>
      (!only || j.kind === only) &&
      (!match || j.file.includes(match)) &&
      !existsSync(join(dir, j.file)),
  );
  const total = todo.reduce((sum, j) => sum + j.usd, 0);
  const summary = `${todo.length} calls, about ${total.toFixed(2)} USD (ceiling ${MAX_CALLS} calls)`;

  if (flags.includes("--dry-run")) {
    for (const j of todo) {
      const sent = existsSync(join(dir, `${j.file}.request.json`)) ? "  (already sent)" : "";
      console.log(`${j.usd.toFixed(4)} USD  ${j.model}  -> ${j.file}${sent}`);
    }
    console.log(summary);
    return;
  }

  const key = process.env.FAL_KEY;
  if (!key) throw new Fatal("FAL_KEY is not set in the environment");
  console.log(summary);
  for (const sub of ["sounds", "icons", "music"]) mkdirSync(join(dir, sub), { recursive: true });

  let failed = 0;
  let inARow = 0;
  for (const job of todo) {
    try {
      await (flags.includes("--direct") ? runDirect : run)(job, dir, key);
      inARow = 0;
      console.log(`saved ${job.file}`);
    } catch (error) {
      if (error instanceof Fatal) throw error;
      failed++;
      const reason = (error as Error).message.replaceAll(key, "[key]");
      console.error(`failed ${job.file}: ${reason}`);
      if (++inARow >= 3) throw new Fatal("three failures in a row; stopping");
    }
  }
  console.log(`done: ${todo.length - failed} saved, ${failed} failed, in ${dir}`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  // Only the message: nothing that could carry a header.
  const key = process.env.FAL_KEY;
  const message = error instanceof Error ? error.message : "unknown error";
  console.error(key ? message.replaceAll(key, "[key]") : message);
  process.exitCode = 1;
});
