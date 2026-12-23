/** Where the page starts: the game on a computer, a page about it on a phone. */
import { isPhone } from "./phone";

const { userAgent, userAgentData } = navigator as Navigator & {
  userAgentData?: { mobile?: boolean };
};
const phone = isPhone({
  userAgent,
  mobile: userAgentData?.mobile,
  finePointer: matchMedia("(any-pointer: fine)").matches,
  coarsePointer: matchMedia("(any-pointer: coarse)").matches,
  shortSide: Math.min(screen.width, screen.height),
});

// Loaded only now, so that a phone does not download the game.
if (phone) void import("./phoneView").then(({ showPhonePage }) => showPhonePage());
else void import("./main");
