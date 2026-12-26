/** What this browser says about the device it runs on, for `phone.ts`. */
import type { Device } from "./phone";

export function thisDevice(): Device {
  const { userAgent, userAgentData, maxTouchPoints } = navigator as Navigator & {
    userAgentData?: { mobile?: boolean };
  };
  return {
    userAgent,
    mobile: userAgentData?.mobile,
    touchPoints: maxTouchPoints,
    finePointer: matchMedia("(any-pointer: fine)").matches,
    coarsePointer: matchMedia("(any-pointer: coarse)").matches,
    shortSide: Math.min(screen.width, screen.height),
  };
}
