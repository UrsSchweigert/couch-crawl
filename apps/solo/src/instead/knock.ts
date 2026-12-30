/** By the device itself: an iPhone has no vibration for pages. An iPad has none at all. */
import { Haptics, ImpactStyle } from "@capacitor/haptics";
import { touchSettings } from "../../../game/src/touchSettings";

export function knock(): void {
  if (touchSettings.usual("vibration"))
    void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
}
