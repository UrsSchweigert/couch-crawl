/// <reference types="node" />
/**
 * For the voice test in Firefox and WebKit, which only GitHub has: writes down how far each
 * connection got and which call a stray error came from. Printed only if the test fails.
 */
import type { Browser, BrowserContext } from "@playwright/test";

const lines: string[] = [];
const PREFIX = "voice trace:";

/** In the page, before its own code. */
const watch = (prefix: string): void => {
  const say = (...words: unknown[]): void => console.log(prefix, ...words.map(String));

  const names = new Map<unknown, number>();
  const name = (connection: unknown): string => {
    if (!names.has(connection)) names.set(connection, names.size + 1);
    return `connection ${names.get(connection)}`;
  };

  const Real = window.RTCPeerConnection;
  if (Real)
    window.RTCPeerConnection = class extends Real {
      constructor(config?: RTCConfiguration) {
        super(config);
        const own = name(this);
        say(
          own,
          "made",
          JSON.stringify(config?.iceServers ?? []).replace(/"credential.*?"}/g, "}"),
        );
        this.addEventListener("icecandidate", ({ candidate }) =>
          say(own, "own", candidate?.candidate || "no more"),
        );
        this.addEventListener("icecandidateerror", (event) =>
          say(own, "candidate error", event.errorCode, event.errorText, event.url),
        );
        this.addEventListener("iceconnectionstatechange", () => {
          say(own, "ice", this.iceConnectionState);
          void this.pairs().then((pairs) => say(own, pairs));
        });
        this.addEventListener("connectionstatechange", () => say(own, "all", this.connectionState));
        // LiveKit gives up after 15 s and then closes it.
        setTimeout(() => void this.pairs().then((pairs) => say(own, "after 10 s", pairs)), 10_000);
      }
      async pairs(): Promise<string> {
        const all: Record<string, unknown>[] = [];
        const stats = await this.getStats().catch(() => undefined);
        stats?.forEach((stat: Record<string, unknown>) => all.push(stat));
        const of = (id: unknown): string => {
          const { candidateType, protocol, address, port } = all.find((s) => s.id === id) ?? {};
          return [candidateType, protocol, address, port].join(" ");
        };
        const pairs = all.filter(({ type }) => type === "candidate-pair");
        const told = pairs.map(
          (p) => `${of(p.localCandidateId)} > ${of(p.remoteCandidateId)} ${p.state}`,
        );
        return `pairs: ${told.join(" | ") || "none"}`;
      }
      override setRemoteDescription(description: RTCSessionDescriptionInit): Promise<void> {
        const theirs = description.sdp?.match(/a=candidate:.*/g) ?? [];
        say(name(this), "description", description.type, theirs.join(" | "));
        return super.setRemoteDescription(description);
      }
      override addIceCandidate(candidate?: RTCIceCandidateInit | null): Promise<void> {
        say(name(this), "theirs", candidate?.candidate || "no more");
        return super.addIceCandidate(candidate ?? undefined).catch((error: unknown) => {
          say("candidate refused", error);
          throw error;
        });
      }
    };

  /** Says from where a call was made whose promise ends in an AbortError. */
  const tell = (owner: object | undefined, method: string): void => {
    const real = (owner as Record<string, unknown> | undefined)?.[method];
    if (typeof real !== "function") return;
    (owner as Record<string, unknown>)[method] = function (this: unknown, ...args: unknown[]) {
      const from = new Error().stack;
      const answer = real.apply(this, args) as unknown;
      if (!(answer instanceof Promise)) return answer;
      // Passed on: what nobody catches must still count as not caught.
      return answer.catch((error: unknown) => {
        if ((error as Error)?.name === "AbortError") say(method, "aborted, called from", from);
        throw error;
      });
    };
  };
  tell(HTMLMediaElement.prototype, "play");
  tell(window, "fetch");
  tell(navigator.locks, "request");
  tell(ReadableStream.prototype, "pipeTo");
  tell(ReadableStream.prototype, "cancel");
  tell(WritableStream.prototype, "abort");
  tell(WritableStream.prototype, "close");
  for (const method of ["close", "resume", "suspend"]) tell(AudioContext.prototype, method);
  for (const method of ["json", "text", "arrayBuffer", "blob"]) tell(Response.prototype, method);
  addEventListener("pagehide", () => say("the page is left"));
  addEventListener("unhandledrejection", ({ reason }) =>
    say("nobody caught", reason, (reason as Error)?.stack ?? ""),
  );
};

/** Before anything else is added to the context: another stand-in for the connections goes around it. */
export async function trace(context: BrowserContext, name: string): Promise<void> {
  await context.addInitScript(watch, PREFIX);
  const say = (words: string): void => {
    lines.push(`${new Date().toISOString().slice(11, 23)} ${name} ${words}`);
  };
  context.on("console", (message) => {
    if (message.text().startsWith(PREFIX)) say(message.text().slice(PREFIX.length + 1));
  });
  context.on("weberror", (found) => {
    const error = found.error();
    say(`page error ${error.message}\n${error.stack}`);
  });
}

/** Two connections in one page, without any server and then with a (made-up) microphone in use. */
async function probe(browser: Browser, url: string): Promise<string> {
  const page = await (await browser.newContext()).newPage();
  await page.goto(url);
  const told = page.evaluate(async () => {
    const once = async (): Promise<string> => {
      const [a, b] = [new RTCPeerConnection(), new RTCPeerConnection()];
      const own: string[] = [];
      a.onicecandidate = ({ candidate }) => {
        if (candidate?.candidate) own.push(candidate.candidate);
        void b.addIceCandidate(candidate ?? undefined).catch(() => {});
      };
      b.onicecandidate = ({ candidate }) =>
        void a.addIceCandidate(candidate ?? undefined).catch(() => {});
      a.createDataChannel("probe");
      await a.setLocalDescription(await a.createOffer());
      await b.setRemoteDescription(a.localDescription!);
      await b.setLocalDescription(await b.createAnswer());
      await a.setRemoteDescription(b.localDescription!);
      await new Promise((done) => setTimeout(done, 4000));
      const state = `${a.connectionState}, own: ${own.join(" | ") || "none"}`;
      a.close();
      b.close();
      return state;
    };
    const without = await once();
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(String);
    const using = typeof stream === "string" ? stream : "in use";
    return `probe without microphone: ${without}\nprobe, microphone ${using}: ${await once()}`;
  });
  const late = new Promise<string>((done) => setTimeout(() => done("probe: no answer"), 20_000));
  return Promise.race([told.catch(String), late]);
}

/** After a failure: all that was written down. */
export async function printTrace(browser: Browser, url: string): Promise<void> {
  console.log(lines.join("\n"));
  console.log(await probe(browser, url).catch(String));
}
