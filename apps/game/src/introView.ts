/** The film that introduces a boss, over the game. When what is shown is in intro.ts. */
import { INTROS, INTRO_SECONDS, introName, pictureFor, shotAt, type Picture } from "./intro";
import { hide, write } from "./onPage";
import { TOUCH } from "./touch";

const FOLDER = "./assets/intro/";
/** The film may be this far from where it should be, in seconds, before it jumps there. */
const DRIFT = 0.3;

export interface IntroState {
  /** `EnemyType` of the boss. */
  boss: number;
  /** Seconds left of it. */
  left: number;
  paused: boolean;
}

export class IntroView {
  private readonly panel = document.querySelector<HTMLElement>("#intro")!;
  private readonly film = this.panel.querySelector("video")!;
  private readonly still = this.panel.querySelector("img")!;
  private readonly name = this.panel.querySelector<HTMLElement>("b")!;
  private readonly about = this.panel.querySelector<HTMLElement>("p")!;
  private readonly button = this.panel.querySelector("button")!;
  private readonly calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  /** The boss whose files are here or on their way. */
  private loaded: number | undefined;
  private picture: Picture | undefined;

  /** `skip`: undefined for who may not. */
  constructor(private readonly skip: () => (() => void) | undefined) {
    this.button.onclick = () => {
      this.button.blur();
      this.skip()?.();
    };
    // A thumb still on the screen as the film begins must not end it: a tap only brings the button.
    // The class makes it a new turn of the panel (freshPanels.ts), so a second tap at once is too soon.
    if (TOUCH)
      this.panel.addEventListener("click", (event) => {
        if (event.target !== this.button) this.panel.classList.add("asking");
      });
    // A picture that is missing leaves the dark ground and the name.
    this.still.onerror = () => (this.still.hidden = true);
  }

  /** Once per drawn frame: the boss still to be met on this floor, whose files are fetched. */
  expect(boss: number | undefined): void {
    if (boss === this.loaded) return;
    this.loaded = boss;
    const file = boss === undefined ? undefined : INTROS[boss]?.file;
    hide(this.still, file === undefined);
    if (file === undefined) {
      this.still.removeAttribute("src");
      this.film.replaceChildren();
      this.film.load();
      return;
    }
    this.still.src = `${FOLDER}${file}.webp`;
    if (this.calm.matches) return;
    this.film.replaceChildren(
      ...(["webm", "mp4"] as const).map((type) => {
        const source = document.createElement("source");
        source.src = `${FOLDER}${file}.${type}`;
        source.type = `video/${type}`;
        return source;
      }),
    );
    this.film.load();
  }

  /** Once per drawn frame, after `expect`; undefined while nobody is introduced. */
  show(state: IntroState | undefined): void {
    hide(this.panel, state === undefined);
    if (!state) {
      if (this.picture) this.film.pause();
      this.picture = undefined;
      this.panel.classList.remove("asking");
      return;
    }
    const { boss, left, paused } = state;
    const intro = INTROS[boss];
    if (!intro) return;
    const seconds = Math.min(Math.max(INTRO_SECONDS - left, 0), INTRO_SECONDS);
    const calm = this.calm.matches;
    // Enough of it to play on.
    const ready = this.film.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA;
    this.picture = pictureFor(this.picture, { seconds, calm, ready });
    const film = this.picture === "film";
    hide(this.film, !film);
    if (film) this.play(seconds, paused);
    const { zoom, x, y } = calm ? { zoom: 1, x: 0, y: 0 } : shotAt(intro, seconds);
    const transform = `translate(${x * 100}%, ${y * 100}%) scale(${zoom})`;
    this.film.style.transform = this.still.style.transform = transform;
    // At once with a still: there is nothing to wait for.
    this.name.classList.toggle("shown", !film || seconds >= intro.name);
    write(this.name, introName(boss));
    const mine = this.skip() !== undefined;
    hide(this.button, !mine || (TOUCH && !this.panel.classList.contains("asking")));
    hide(this.about, mine);
  }

  private play(seconds: number, paused: boolean): void {
    const { film } = this;
    // It ends before the introduction does, and its last picture stays.
    const at = Number.isFinite(film.duration) ? Math.min(seconds, film.duration) : seconds;
    if (Math.abs(film.currentTime - at) > DRIFT && !film.seeking) film.currentTime = at;
    if (paused || film.ended) film.pause();
    // Refused in some browsers' power saving: then it moves by the jumps above.
    else if (film.paused) film.play().catch(() => {});
  }
}
