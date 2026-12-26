/**
 * Where the page starts: the game on a computer, a page about it on a phone, the same page first on a
 * tablet. A browser that cannot run the game has been told so before (public/able.js).
 */
import { thisDevice } from "./device";
import { couldNotStart, loading, watchTheStart } from "./loadingScreen";
import { OPENING } from "./loadingWords";
import { isPhone, isTablet } from "./phone";
import { read, tab, write } from "./profile";

/** "1" once this tab's player wants to play on a tablet: a reload does not ask again. */
const TABLET_STORE = "cc.tablet";

function play(): void {
  loading.say(OPENING);
  watchTheStart();
  import("./main").catch(couldNotStart);
}

const device = thisDevice();
const unable = !document.querySelector<HTMLElement>("#unable")!.hidden;

// The game is loaded only where it is played, so that a phone does not download it.
if (isPhone(device)) {
  void import("./phoneView").then(({ showPhonePage }) => {
    loading.hide();
    // A phone that asks for desktop pages: this page matters more than what its browser lacks.
    document.documentElement.classList.remove("unable");
    showPhonePage();
  }, couldNotStart);
} else if (!unable) {
  if (isTablet(device) && read(tab, TABLET_STORE) !== "1") {
    void import("./phoneView").then(({ showPhonePage }) => {
      loading.hide();
      showPhonePage(() => {
        write(tab, TABLET_STORE, "1");
        play();
      });
    }, couldNotStart);
  } else play();
}
