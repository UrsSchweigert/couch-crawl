/**
 * The screens of a page by the part of its address after the "#": each is a step back in the
 * browser and on a phone, and a reload stays where it was.
 */
export const screenNow = (): string => window.location.hash.slice(1);

export function goTo(screen: string): void {
  if (screenNow() === screen) return;
  window.location.hash = screen;
}

/** Without a step back: what was on the screen is gone. */
export function replaceBy(screen: string): void {
  const { pathname, search } = window.location;
  window.history.replaceState(null, "", `${pathname}${search}${screen && `#${screen}`}`);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

/** Every screen starts at its top. */
export function onScreen(draw: (screen: string) => void): void {
  window.addEventListener("hashchange", () => {
    draw(screenNow());
    window.scrollTo(0, 0);
  });
}
