/** Whether the system asks for less motion: then nothing shakes, and lights burn steadily. */
const wish =
  typeof window === "undefined"
    ? undefined
    : window.matchMedia?.("(prefers-reduced-motion: reduce)");

export const isCalm = (): boolean => wish?.matches ?? false;
