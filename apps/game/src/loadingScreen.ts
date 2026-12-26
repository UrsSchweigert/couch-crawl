/**
 * The loading screen of the game page. It is up from the first moment (index.html), and until it goes
 * it also says when the game could not start: a page that fails must not just stay dark.
 */
import { Loading, errorWords } from "@couch-crawl/admin/loading";
import { Broken } from "./broken";
import { reportFailure } from "./failures";
import { COMPUTER } from "./loadingWords";

export const loading = new Loading(document.querySelector<HTMLElement>("#loading")!, true);

/** Where nothing goes on by itself any more. */
export function couldNotStart(error?: unknown): void {
  // The first thing that broke is the cause.
  if (loading.failed) return;
  loading.fail("The game could not start", COMPUTER, errorWords(error));
  reportFailure("start", error);
}

/** After an error the game draws nothing for so many seconds: it has stopped. */
const stopped = new Broken(3, (error) => reportFailure("error", error));
/** The picture has not come back for so many seconds: it will not. */
const dark = new Broken(30, () => reportFailure("graphics"));
/** Called after each picture that the game has drawn. */
export const drawn = (): void => stopped.fine();

/** While the game is not there yet an error is its end. A later one is if nothing is drawn after it. */
export function watchTheStart(): void {
  window.addEventListener("error", ({ error, message, filename }) => {
    // Those of a browser's extensions are not ours.
    if (!filename.startsWith(window.location.origin)) return;
    if (message.startsWith("ResizeObserver")) return;
    if (loading.shown) couldNotStart(error ?? message);
    else stopped.broke(error ?? message);
  });
  setInterval(() => {
    for (const one of [stopped, dark]) one.check(document.visibilityState === "visible");
  }, 1000);
  window.addEventListener("pagehide", () => {
    for (const one of [stopped, dark]) one.leave();
  });
}

/**
 * A tablet or an old computer may run out of graphics memory; the browser then takes the picture away
 * and leaves the page black. It mostly comes back by itself.
 */
export function watchThePicture(canvas: HTMLCanvasElement): void {
  let gone: ReturnType<typeof setTimeout> | undefined;
  let told = false;
  canvas.addEventListener("webglcontextlost", () => {
    clearTimeout(gone);
    dark.broke(undefined);
    gone = setTimeout(() => {
      // The first thing that broke is the cause.
      if (loading.failed) return;
      told = true;
      loading.fail(
        "The picture is gone",
        `This device has run short of graphics memory. ${COMPUTER}`,
      );
    }, PICTURE_BACK_MS);
  });
  canvas.addEventListener("webglcontextrestored", () => {
    clearTimeout(gone);
    dark.fine();
    if (told) loading.recover();
    told = false;
  });
}
const PICTURE_BACK_MS = 3000;
