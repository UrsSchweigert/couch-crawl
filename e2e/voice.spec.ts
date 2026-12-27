/// <reference types="node" />
/**
 * Voice chat with a made-up microphone against a local media server: join, speak, the
 * key, the team lead's mute, a reload, and a media server that cannot be reached.
 */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { RoomServiceClient } from "livekit-server-sdk";
import { printTrace, trace } from "./voiceTrace";

const errors: string[] = [];

/** Firefox and WebKit run on GitHub only: a failure there has to say all it can. */
const TRACED = !!process.env.E2E_BROWSER;
test.afterEach(async ({ browser, baseURL }, info) => {
  if (TRACED && info.status !== info.expectedStatus)
    await printTrace(browser, `${baseURL}/?online`);
});

/**
 * A steady tone made in the page stands in for the microphone, on every system: the browser's own
 * fake one only beeps now and then, which did not show as speaking in CI, and on a Mac it waits
 * for the system to allow the microphone.
 */
const toneForMicrophone = (): void => {
  navigator.mediaDevices.getUserMedia = () => {
    const context = new AudioContext();
    const tone = context.createOscillator();
    const out = context.createMediaStreamDestination();
    tone.connect(out);
    tone.start();
    return Promise.resolve(out.stream);
  };
};

/** Remembers the page's connections, to ask them which servers they were given. */
const rememberConnections = (): void => {
  const page = window as never as { connections: RTCPeerConnection[] };
  page.connections = [];
  window.RTCPeerConnection = new Proxy(window.RTCPeerConnection, {
    construct(target, args: [RTCConfiguration?]) {
      const connection = new target(...args);
      page.connections.push(connection);
      return connection;
    },
  });
};
const iceServers = (page: Page) =>
  page.evaluate(() =>
    (window as never as { connections: RTCPeerConnection[] }).connections.flatMap((connection) =>
      (connection.getConfiguration().iceServers ?? []).flatMap(({ urls }) => urls),
    ),
  );

async function open(browser: Browser): Promise<Page> {
  // Firefox knows no such permission in tests; there a setting stands for it (`browser.ts`).
  const permissions = browser.browserType().name() === "firefox" ? [] : ["microphone"];
  const context = await browser.newContext({ permissions });
  if (TRACED) await trace(context, `page ${browser.contexts().length}`);
  await context.addInitScript(toneForMicrophone);
  await context.addInitScript(rememberConnections);
  const page = await context.newPage();
  page.on("pageerror", ({ message }) => {
    // LiveKit closes what it reads from twice when a WebSocket ends in WebKit; nothing comes of it.
    const twice = "ReadableStreamDefaultController is not in a state where it can be closed";
    if (browser.browserType().name() === "webkit" && message === twice) return;
    errors.push(message);
  });
  return page;
}

async function join(page: Page, url: string, name: string, microphone: boolean): Promise<void> {
  await page.goto(url);
  await page.locator("#join input[name=name]").fill(name);
  const tick = page.locator("#join .mic input");
  await expect(tick).toBeVisible();
  // Off until the player says so.
  await expect(tick).not.toBeChecked();
  if (microphone) {
    await tick.check();
    await expect(page.locator("#join .mic .note")).toContainText("Say something");
    await expect.poll(() => page.locator("#join meter").getAttribute("value")).not.toBeNull();
  }
  await page.locator("#join input[name=name]").press("Enter");
}

/** The test's WebKit for Linux may be built without the connections that voice needs; Safari has them. */
test.beforeEach(async ({ browser, browserName }) => {
  if (browserName !== "webkit") return;
  const page = await browser.newPage();
  const there = await page.evaluate(() => "RTCPeerConnection" in window);
  await page.close();
  test.skip(!there, "This WebKit has no WebRTC: voice in Safari is tried by hand.");
});

const row = (page: Page, name: string) => page.locator("#party li", { hasText: name });

test("two players talk, and the team lead mutes one", async ({ browser }, info) => {
  const [ada, bo] = [await open(browser), await open(browser)];
  await join(ada, "/?online&lights=off", "Ada", false);
  await join(bo, `${ada.url()}&lights=off`, "Bo", true);

  // Ada did not tick: she hears, and is not heard.
  await expect(ada.locator("#mic")).toHaveText("Microphone off (V)");
  await expect(bo.locator("#mic")).toHaveText("Microphone on (V)");
  await expect(ada.locator("audio[data-voice]")).toHaveCount(1);
  await expect(bo.locator("audio[data-voice]")).toHaveCount(0);
  // Bo's tone is heard: Bo is shown as speaking on both.
  await expect(row(ada, "Bo")).toHaveClass(/speaking/);
  await expect(row(bo, "Bo")).toHaveClass(/speaking/);
  await expect(row(ada, "Ada")).not.toHaveClass(/speaking/);

  // The browsers ask our own servers only, not those of Google and Twilio that LiveKit knows.
  for (const page of [ada, bo]) {
    const servers = await iceServers(page);
    expect(servers).not.toEqual([]);
    expect(servers.filter((url) => url !== info.config.metadata.stun)).toEqual([]);
  }

  // The key turns the own microphone on; the help lists it.
  await ada.keyboard.press("v");
  await expect(ada.locator("#mic")).toHaveText("Microphone on (V)");
  await expect(row(bo, "Ada")).toHaveClass(/speaking/);
  await ada.keyboard.press("h");
  await expect(ada.locator("#help")).toContainText("Microphone");
  await expect(ada.getByRole("button", { name: "Microphone: on (V)" })).toBeVisible();
  await ada.keyboard.press("h");
  await ada.keyboard.press("v");
  await expect(ada.locator("#mic")).toHaveText("Microphone off (V)");
  await expect(row(bo, "Ada")).not.toHaveClass(/speaking/);

  // What the media server itself lets Bo do.
  const rooms = new RoomServiceClient(info.config.metadata.media as string, "devkey", "secret");
  const bos = async () => {
    const found = [];
    for (const { name } of await rooms.listRooms())
      for (const p of await rooms.listParticipants(name))
        if (p.identity.startsWith("1.")) found.push(p);
    return found.map((p) => ({ speaks: p.permission?.canPublish, tracks: p.tracks.length }));
  };
  await expect.poll(bos).toEqual([{ speaks: true, tracks: 1 }]);

  // Ada made the session, so she has the controls of the team lead.
  await ada.locator("#host summary").click();
  const boRow = ada.locator("#host li", { has: ada.locator(".name", { hasText: "Bo" }) });
  await boRow.getByRole("button", { name: "Mute", exact: true }).click();
  await expect(bo.locator("#mic")).toHaveText("Muted by the team lead");
  await expect(ada.locator("audio[data-voice]")).toHaveCount(0);
  await expect.poll(bos).toEqual([{ speaks: false, tracks: 0 }]);
  await bo.keyboard.press("v");
  await expect(bo.locator("#mic")).toHaveText("Muted by the team lead");

  // A reload while muted: still muted, and the server says so too.
  await bo.reload();
  await expect(bo.locator("#mic")).toHaveText("Muted by the team lead");
  await expect.poll(bos).toEqual([{ speaks: false, tracks: 0 }]);

  // Unmuted, the microphone stays off until Bo turns it on.
  await boRow.getByRole("button", { name: "Unmute" }).click();
  await expect(bo.locator("#mic")).toHaveText("Microphone off (V)");
  await expect.poll(bos).toEqual([{ speaks: true, tracks: 0 }]);
  await bo.locator("#mic").click();
  await expect(bo.locator("#mic")).toHaveText("Microphone on (V)");
  await expect(row(ada, "Bo")).toHaveClass(/speaking/);

  // A reload of the tab keeps the microphone as it was.
  await bo.reload();
  await expect(bo.locator("#mic")).toHaveText("Microphone on (V)");
  await expect(row(ada, "Bo")).toHaveClass(/speaking/);

  // Removed from the game is removed from the voice room.
  await boRow.getByRole("button", { name: "Remove" }).click();
  await boRow.getByRole("button", { name: /Confirm/ }).click();
  await expect.poll(bos).toEqual([]);
  await expect(ada.locator("audio[data-voice]")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("without a way to the media server the game goes on", async ({ browser }) => {
  errors.length = 0;
  const page = await open(browser);
  // As behind a company firewall: the connection is taken and dropped.
  await page.routeWebSocket(/:7890\//, (socket) => void socket.close());
  await page.route(/:7890\//, (route) => route.abort());
  await join(page, "/?online&lights=off", "Ada", true);
  await expect(page.locator("#mic")).toHaveText("Voice unavailable");
  const at = () =>
    page.evaluate(() => (window as never as { couchNet: { view(): unknown } }).couchNet.view());
  await expect.poll(at).toBeTruthy();
  const before = await at();
  await page.keyboard.down("d");
  await expect.poll(at).not.toEqual(before);
  await page.keyboard.up("d");
  expect(errors).toEqual([]);
});
