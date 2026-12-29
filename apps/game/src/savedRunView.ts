/** The first screen of the app for gamers while a run is saved: go on with it, or begin a new one. */
import { LOOKS } from "./hudState";
import { placeName } from "./placeText";
import { savedRun, type SavedRun } from "./savedRun";

/** `fresh`: a new run is wanted, or there is none to go on with. */
export function offerSavedRun(goOn: (run: SavedRun) => void, fresh: () => void): void {
  const panel = document.querySelector<HTMLElement>("#saved-run")!;
  const [where, words] = [panel.querySelector("b")!, panel.querySelector("p")!];
  const [first, second] = panel.querySelectorAll("button");
  const run = savedRun();
  if (run === "none") return fresh();

  const leave = (then: () => void) => (): void => {
    panel.hidden = true;
    then();
  };
  const button = (of: HTMLButtonElement, text: string, act: () => void): void => {
    of.textContent = text;
    of.onclick = act;
  };
  if (run === "unreadable") {
    where.hidden = second!.hidden = true;
    words.textContent =
      "Your saved run cannot go on. It is damaged, or it comes from another version of the game.";
    button(first!, "New run", leave(fresh));
  } else {
    const offer = (): void => {
      // The class is a new turn of the panel: a second tap at once does not answer (freshPanels.ts).
      panel.classList.remove("asking");
      words.textContent = `Your ${LOOKS[run.world.heroes[0]!.heroClass].name} goes on where you stopped.`;
      button(
        first!,
        "Continue",
        leave(() => goOn(run)),
      );
      button(second!, "New run", ask);
    };
    const ask = (): void => {
      panel.classList.add("asking");
      words.textContent = "A new run replaces the saved one, which is then gone for good.";
      button(first!, "Keep it", offer);
      button(second!, "Replace it", leave(fresh));
    };
    where.textContent = placeName(run.world.room.level ?? 1);
    offer();
  }
  panel.hidden = false;
}
