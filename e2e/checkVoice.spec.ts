/// <reference types="node" />
/**
 * The connection test's voice part against a real media server: each way is tried by itself, and none
 * is said to work that the server does not have. The relay for company networks needs a certificate
 * that browsers trust, so here there is none.
 */
import { expect, test } from "@playwright/test";
import { liveKit } from "../services/game/src/livekit";

test("each way of voice is told apart", async ({ page }, info) => {
  const { media, admin } = info.config.metadata as { media: string; admin: string };
  const server = liveKit({ url: media.replace("http", "ws"), key: "devkey", secret: "secret" });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // A way failed once on a build machine and left no trace: say how far each connection got.
  page.on("console", (message) => console.log(Date.now(), message.text()));
  await page.addInitScript(() => {
    const Real = window.RTCPeerConnection;
    window.RTCPeerConnection = class extends Real {
      constructor(config?: RTCConfiguration) {
        super(config);
        this.addEventListener("icecandidate", (event) => {
          console.log("voice: own", event.candidate?.candidate ?? "no more");
        });
        this.addEventListener("iceconnectionstatechange", () => {
          const theirs = this.remoteDescription?.sdp.match(/a=candidate:.*/g)?.join(" | ");
          console.log("voice: ice", this.iceConnectionState, theirs ?? "");
        });
      }
    };
  });
  await page.goto(`${admin}/check.html`);
  const tryWay = async (way: string): Promise<boolean | undefined> => {
    await server.createRoom("check-test");
    const token = await server.token("check-test", `check-${way}`, false);
    return page.evaluate(
      async ([way, url, token]) => {
        const path = "/src/check/voice.ts";
        const { tryVoice } = (await import(/* @vite-ignore */ path)) as {
          tryVoice(way: string, url: string, token: string): Promise<boolean | undefined>;
        };
        return tryVoice(way!, url!, token!);
      },
      [way, server.url, token],
    );
  };
  expect(await tryWay("udp")).toBe(true);
  expect(await tryWay("tcp")).toBe(true);
  expect(await tryWay("tls")).toBeUndefined();
  expect(errors).toEqual([]);
  await server.deleteRoom("check-test");
});
