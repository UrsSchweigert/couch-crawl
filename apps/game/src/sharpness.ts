/**
 * Draws the game with as many pixels as the screen shows of it, up to twice the layout's 1280 by
 * 720. Everything keeps its place and size in layout units: the camera zooms by the same factor,
 * from the upper left corner, so what is fixed to the screen grows with it.
 */
import Phaser from "phaser";
import { SCREEN_HEIGHT, SCREEN_WIDTH, pixelScale, shownWidth } from "./pixelScale";

export { SCREEN_HEIGHT, SCREEN_WIDTH };

export class Sharpness {
  private on = true;
  private applied = 0;
  private most = Infinity;

  constructor(private readonly scene: Phaser.Scene) {
    const { main } = scene.cameras;
    main.setOrigin(0, 0);
    // Phaser takes the middle of the camera for its origin when it works out what is in view.
    const camera = main as unknown as { preRender: () => void };
    const preRender = camera.preRender.bind(main);
    camera.preRender = () => {
      preRender();
      main.worldView.setTo(
        main.scrollX,
        main.scrollY,
        main.width / main.zoom,
        main.height / main.zoom,
      );
    };
    scene.events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, (thing: unknown) => this.crisp(thing));
    const fit = (): void => this.fit();
    scene.scale.on(Phaser.Scale.Events.RESIZE, fit);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      scene.scale.off(Phaser.Scale.Events.RESIZE, fit),
    );
    this.fit();
  }

  get sharp(): boolean {
    return this.on;
  }

  set sharp(on: boolean) {
    this.on = on;
    this.fit();
  }

  /** Pixels drawn per unit of the layout. */
  get scale(): number {
    return this.applied;
  }

  /** Never more pixels per unit than this, however many the screen shows: for `?measure=why`. */
  limit(most = Infinity): void {
    this.most = most;
    this.fit();
  }

  centerOn(x: number, y: number): void {
    this.scene.cameras.main.setScroll(x - SCREEN_WIDTH / 2, y - SCREEN_HEIGHT / 2);
  }

  /** Words are drawn into pictures of their own, which need the pixels too. */
  private crisp(thing: unknown): void {
    if (thing instanceof Phaser.GameObjects.Text) thing.setResolution(this.applied);
  }

  private fit(): void {
    const { scale, cameras, children } = this.scene;
    const { width, height } = scale.parentSize;
    const { devicePixelRatio } = window;
    const next = Math.min(
      pixelScale(shownWidth(width, height), devicePixelRatio, this.on),
      this.most,
    );
    const [wide, high] = [Math.round(SCREEN_WIDTH * next), Math.round(SCREEN_HEIGHT * next)];
    const same = scale.gameSize.width === wide && scale.gameSize.height === high;
    if (next === this.applied && same) return;
    this.applied = next;
    // This announces a resize again, which then finds nothing left to do.
    scale.setGameSize(wide, high);
    cameras.main.setZoom(next);
    for (const thing of children.list) this.crisp(thing);
  }
}
