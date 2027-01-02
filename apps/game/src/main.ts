import Phaser from "phaser";
import {
  Button,
  EntityKind,
  HOST_SLOT,
  HeroClass,
  MAX_PLAYERS,
  isHeroClass,
  neededClass,
  holidayOn,
  type HeroClassValue,
  type Holiday,
  facingAsSlot,
  type ChestRow,
  type ShopAct,
  type RunSummary,
  NO_QUESTS,
  type QuestState,
} from "@couch-crawl/protocol";
import {
  feltBy,
  takeFelt,
  ALL_INTROS,
  ARENA,
  FILMED,
  REVIVE_RANGE,
  REVIVE_TICKS,
  RunResult,
  TICK_RATE,
  windLeft,
  summarise,
  BOSSES,
  EnemyType,
  ALL_SECRETS,
  LAST_FLOOR,
  leadsToHall,
  loadsOnArrival,
  inCastingHall,
  wayUp,
  hallState,
  isBoss,
  CASTING_HALL,
  inArena,
  loneBoss,
  lineOfSight,
  CONTAINER_RADIUS,
  doorLeaf,
  Action,
  aidOf,
  ENEMY_KINDS,
  EXIT_RADIUS,
  EnemyState,
  RUN_STEP,
  firstSeed,
  generateFloor,
  HERO_RADIUS,
  CLASSES,
  Missile,
  Marked,
  treatable,
  turned,
  Ailment,
  carries,
  shotKind,
  TICK_SECONDS,
  TrapPhase,
  addEnemy,
  addHero,
  catchUp,
  HeroWays,
  doneShopping,
  pickBoon,
  propose,
  shopState,
  vote,
  questState,
  chooseClass,
  looksOf,
  weaponLook,
  maxHealth,
  runningOf,
  createWorld,
  removeHero,
  step,
  type FiendType,
  type Hero,
  type HeroInput,
  type Point,
  type Room,
  type World,
  stairsHinted,
  KEEPER_RADIUS,
  Ware,
  hasFloorMap,
  keeperSpot,
  whatIsLeft,
  type Drop,
  questsHinted,
  SHRINE_RADIUS,
  Shrine,
  exploreCell,
  secretProgress,
  isIntroduced,
  skipIntro,
  PACK_TRIGGER_RANGE,
  eliteName,
} from "@couch-crawl/sim";
import { burstsAmong, stopsFlight } from "./slag";
import { addHealers, botInputs } from "./bots";
import { Leaps } from "./afterImages";
import { AidView } from "./aidView";
import { type HeroMemory, facing, frameName, heroPose, heroStride, newHero, voiceOf } from "./anim";
import {
  ATLAS,
  HERO_GLOW,
  addStartPages,
  artIsLoading,
  fit,
  hasFloor,
  heroArt,
  keepParty,
  preloadArt,
} from "./art";
import { FONT, loadFonts } from "./fonts";
import { RARITY_COLORS, gearCard } from "./gearText";
import { gate } from "./fullGame";
import { GhostView } from "./ghostView";
import { GuideView } from "./guideView";
import { VillageTalk, folkTarget, folkTargets } from "./villageTalk";
import { VillageView } from "./villageView";
import { HeroPanel } from "./heroPanel";
import { SignalButtons } from "./signalButtons";
import { SignalView } from "./signalView";
import { Screams } from "./screams";
import { SecretView } from "./secretView";
import { ShrineView, type ShrineSight } from "./shrineView";
import { EbbClock, ebbLeft } from "./shrineLooks";
import { SHRINE_COLORS } from "./shrineText";
import { colorIndex, colorOf, cssColor, setColors, setOwnColor } from "./playerColors";
import {
  browser,
  nameIn,
  read,
  rememberColor,
  rememberName,
  switchedOn,
  tab,
  wishedColor,
  write,
} from "./profile";
import { OneBatch } from "./oneBatch";
import { SCREEN_HEIGHT, SCREEN_WIDTH, Sharpness } from "./sharpness";
import { SOLO_APP } from "./soloApp";
import {
  BUTTON_NAME,
  BUTTON_STORE,
  buttonSkill,
  buttonWords,
  keptAs,
  nextSkill,
  type MouseButton,
} from "./mouseButtons";
import {
  AUTO_STORE,
  BRIEFING_STORE,
  MARKS_STORE,
  NUMBERS_STORE,
  PROLOGUE_STORE,
  SHARP_STORE,
  WELCOME_STORE,
} from "./stores";
import { isCalm } from "./calm";
import { Numbers } from "./numbers";
import { NumbersView } from "./numbersView";
import { Briefing, BriefingView } from "./briefingView";
import { Prologue } from "./prologueText";
import { PrologueView } from "./prologueView";
import { Welcome } from "./welcomeText";
import { WelcomeView } from "./welcomeView";
import { BossView } from "./bossView";
import { DepartView, type Departing } from "./departView";
import { IntroView, type IntroState } from "./introView";
import { MercyView } from "./mercyView";
import { StandInView } from "./standInView";
import { FightStart, bossPanel, hallPanel } from "./bossText";
import { missingLine } from "./secretText";
import { LANGUAGES, language } from "./language";
import { switchLanguage } from "./languageChoice";
import { HallRenderer, plateMarks } from "./hallView";
import {
  startClass,
  startDifficulty,
  startDay,
  startFloor,
  startHealers,
  startPuzzle,
  startQuests,
  startReward,
  startSeed,
} from "./start";
import { cardLine, favoured, giftLine, nextStep, type QuestSight } from "./questText";
import { QuestView, questMarks } from "./questView";
import { HelpView } from "./helpView";
import { PauseView, type Standing } from "./pauseView";
import { volumeWords } from "./music";
import {
  LARGER_TEXT,
  MUSIC_NAME,
  NUMBERS_NAME,
  STORY_LANGUAGE,
  controlRows,
  onOff,
} from "./settingRows";
import type { MapSight } from "./mapView";
import { boonList } from "./boonCards";
import { keyMap, say } from "./keymap";
import { followKeys } from "./keysOnPage";
import { downloadedMB, emptyPace, machine } from "./machine";
import { hallParts, Run, keepStanding, measuredInputs, measuredWorld, parts } from "./measure";
import {
  Figures,
  MeasureView,
  wantsFigures,
  wantsHall,
  wantsMeasure,
  wantsWhy,
} from "./measureView";
import { WHY_TIMES, whyParts, type WhyPart } from "./why";
import { WhyProbe } from "./whyProbe";
import { HeroGear } from "./heroGear";
import { PageLayout } from "./pageLayout";
import { PictureTaker, PicturesNote, sendPicture } from "./pictures";
import { CornerClock, goal, notice, placeName } from "./placeText";
import {
  HelpProgress,
  PLIGHT_WORDS,
  bellSight,
  plightCard,
  plightOf,
  type BellSight,
} from "./plight";
import { PlightCardView } from "./plightCardView";
import { PlightView } from "./plightView";
import { PlaceView } from "./placeView";
import { effectPlace } from "./places";
import { PartyList } from "./partyList";
import { partyLines } from "./partyRows";
import { BarrowView } from "./barrowView";
import { KeeperView } from "./keeperView";
import { ChestView, chestMarks } from "./chestView";
import { MAP_FOR, type KeeperSight } from "./keeperText";
import { lootMarks } from "./keeperMarks";
import { CampView, type CampState } from "./campView";
import { ChatView, type ChatState } from "./chatView";
import { codeIn, hostKeyIn } from "./link";
import { MIC_STORE, joinFromAddress } from "./join";
import { Voice } from "./voice";
import { MicButton } from "./voiceView";
import { fellBelow, namesWebsite, offerScreen, whatNext, type OfferScreen } from "./summary";
import { SummaryView } from "./summaryView";
import { outForGood, troubleOf } from "./trouble";
import { Throwers } from "./throwers";
import { TroubleView } from "./troubleView";
import { TurnWatch } from "./turns";
import { LOOKS } from "./hudState";
import { MissileRenderer, type MissileView } from "./missiles";
import { COMPRESSED } from "./compressed";
import { command, wantsOnline } from "./connect";
import { couldNotStart, drawn, loading, watchThePicture } from "./loadingScreen";
import { FETCHING, JOINING, MISSING } from "./loadingWords";
import { EnemyRenderer, type EnemyView, type ShotView } from "./enemyView";
import { LootView, type LootState } from "./lootView";
import { announcement, reviveProgress } from "./downed";
import { FrameMeter } from "./frameMeter";
import { Hud, type OwnState } from "./hud";
import { GameAudio } from "./sound";
import { HEARING_RANGE } from "./soundEvents";
import type { Watch } from "./watch";
import { MARK_DEPTH, labelDepth } from "./depths";
import { Effects } from "./effects";
import type { EffectShot } from "./effectsEvents";
import type { ClientNet } from "./netcode";
import { FLOOR_DEPTH, Scenery } from "./scenery";
import { spreadNames } from "./nameTags";
import { Onboarding } from "./onboarding";
import { pointer } from "./practice";
import {
  STAIRS_NEAR,
  gathering,
  lastStairsSign,
  lockedSign,
  stairsSign,
  stepHeight,
} from "./stairs";
import type { ShopView } from "./shopText";
import { Below } from "./below";
import { RunKeeper, healersIn, takeChosen, whenLeft } from "./savedRun";
import { underAttack } from "./story";
import { campLine } from "./storyText";
import { followFocus, leaveFocus } from "./focus";
import { HeldKeys, isGameKey, isPressing, isTyping, sampleInput } from "./input";
import {
  MINIMAP_WIDTH,
  Minimap,
  WAY_DOWN_COLOR,
  WAY_UP_COLOR,
  fightHidesMap,
  secretMarks,
} from "./minimap";
import { RING_COLORS } from "./ringLooks";
import { RingView, ringWidth } from "./ringView";
import { type DoorTarget, type Friend, MouseControl, type Target, watchPresence } from "./mouse";
import { PHONE_MOST } from "./pixelScale";
import { TOUCH, mapSpace, upright } from "./touch";
import { AimView } from "./aimView";
import { ThumbView } from "./thumbView";
import { LOW, faceOf, useNear, type Face, type UseKind } from "./thumbs";
import { notUp } from "./notUp";
import { inputToWorld, toScreen, toWorld } from "./view";

/** A dungeon floor has been drawn for so long before this computer says how it does. */
const HEALTH_AFTER_MS = 60_000;
const HUD_DEPTH = 100000;
/** The colour of the arrow of the guided first minute. */
const POINTER_COLOR = 0xf0c766;
/** Its shape, pointing right: a dart, so that no other corner looks like the tip. */
const POINTER = vectors([
  { x: 24, y: 0 },
  { x: -14, y: -14 },
  { x: -5, y: 0 },
  { x: -14, y: 14 },
]);
/** On a phone the button for the pause is beside it. */
const minimapX = (): number =>
  SCREEN_WIDTH -
  MINIMAP_WIDTH -
  (TOUCH ? mapSpace() * (SCREEN_WIDTH / Math.max(window.innerWidth, 1)) : 12);
/**
 * On the web the place as the page loads, with the phone held sideways: it may be turned while the
 * art loads. In the app the window changes, and `fitPage` moves the map with it.
 */
const MINIMAP_X = minimapX();
const MINIMAP_Y = TOUCH ? 12 : 44;
/** A finger covers more than a pointer: so much further from a thing a tap means it (mouse.ts). */
const FINGER = 10;
/** Local play starts over by itself after this long, or at once with Enter. */
const RESTART_TICKS = 20 * TICK_RATE;
/** How long the card about new gear stands. */
const GEAR_NOTE_MS = 5000;
/** Its distance from the lower edge: there, or over the skills where they lie over the game. */
const GEAR_NOTE_UP = { framed: 60, covered: 190, thumbs: 150 };
/** Time in a frame for the bots and the simulation in `?watch`. */
const WATCH_BUDGET_MS = 25;
/** Explored squares before the server has told any. */
/** So far before a boss's arena the missing secrets are said. */
const BOSS_NOTICE = 240;
const NOTHING: ReadonlySet<number> = new Set();

/** A hero as the renderer needs it, from the local world or from the server. */
interface HeroView {
  slot: number;
  heroClass: HeroClassValue;
  /** In Stealth. */
  hidden: boolean;
  /** How weapon and armour look, 0 to 2. */
  looks: readonly [number, number];
  x: number;
  y: number;
  aimX: number;
  aimY: number;
  action: number;
  health: number;
  /** 0 to 1, for a downed hero. */
  revive: number;
  /** The most health they can have. */
  most: number;
  /** Wants to take the stairs. */
  ready?: boolean;
  /** What an elite or boss has left on them, whether a friend is taking it off, and the slow. */
  ailment: number;
  helped: boolean;
  slowed: boolean;
  /** What the abilities of the party are doing for them: `Aid` in packages/sim. */
  aid: number;
}

/** Before the game, which takes its size from the page. */
const page = new PageLayout();

/** `?watch` on the dev server: bots play and this tab looks on. */
let watching: Watch | undefined;

/** `?measure`: the game measures itself (measure.ts). Never in a session. */
const measuring = !wantsOnline() && wantsMeasure() ? new MeasureView() : undefined;

/** What these do is seen where it lands. */
const SHOWN: readonly number[] = [
  ...[Action.FireArrow, Action.ArrowRain, Action.Pillar, Action.Beam, Action.Moonrise],
  ...[Action.Lunge, Action.Everywhere],
];

/** A hero in Stealth: the party still sees where they are. */
const HIDDEN_ALPHA = 0.45;
/** Over a figure whose lamp is out. */
const DARK_TINT = 0x5c5a70;

/**
 * Minimal game app. Local mode (the default) runs the simulation in the tab for one player;
 * online mode (`?online`, then open the resulting address in more tabs on this computer) is a
 * client of the game server.
 * Controls are in `input.ts` and `mouse.ts`; keyboard and mouse work side by side. In local
 * mode B adds a bot hero and N removes the newest one; `?healers=2` starts with two (`bots.ts`).
 */
class GameScene extends Phaser.Scene {
  private world!: World;
  private accumulator = 0;
  private readonly throwers = new Throwers();
  private readonly turns = new TurnWatch();
  private rings!: Phaser.GameObjects.Graphics;
  /** The ring at each of the stairs, where the party gathers, and the sign below it. */
  private gather!: RingView;
  /** Around the downed. */
  private revives!: RingView;
  private signs!: Record<"up" | "down", Phaser.GameObjects.Text>;
  /** The lowest floor this tab has seen; the server does not name the party's. */
  private deepest = 0;
  private run: number | undefined;
  /** One per slot. */
  private bodies: Phaser.GameObjects.Image[] = [];
  private cloths: Phaser.GameObjects.Image[] = [];
  private gear!: HeroGear;
  private heroMemory: (HeroMemory | undefined)[] = [];
  /** The health bar over each hero. */
  private aims: Phaser.GameObjects.Graphics[] = [];
  private scenery!: Scenery;
  private readonly meter = new FrameMeter();
  /** Seconds from opening the page until the game was loaded. */
  private loadSeconds = 0;
  private downloaded = 0;
  /** The frame meter has taken something away: this computer has a hard time. */
  private struggled = false;
  /** `?lights=off` or the L key: the player decides, not the frame meter. */
  private chosen = false;
  /** `?stress`: ten heroes and a hundred enemies, to measure frame time. */
  private stress = false;
  /** In `?measure`: how far it is. */
  private measured: Run | undefined;
  /** In `?measure=why`: the same course, and what is switched off in it. */
  private why: { run: Run<WhyPart>; probe: WhyProbe } | undefined;
  /** The start of a part for which the fight has begun anew. */
  private measuredStart = 0;
  /** `&figures` in a session: frame times in a corner. */
  private figures: Figures | undefined;
  /** Attack warnings and arcs on the floor; on unless the player turns them off with T. */
  private marks = false;
  private frameStart = 0;
  private workMs = 0;
  private minimap!: Minimap;
  private pictures: PictureTaker | undefined;
  private readonly picturesNote = new PicturesNote();
  private enemies!: EnemyRenderer;
  private names: Phaser.GameObjects.Text[] = [];
  private readonly place = new PlaceView();
  private readonly plightCard = new PlightCardView();
  private plights!: PlightView;
  private readonly helpProgress = new HelpProgress();
  private bell: BellSight | undefined;
  private readonly corner = new CornerClock();
  private hud!: Hud;
  private loot!: LootView;
  private missiles!: MissileRenderer;
  private readonly leaps = new Leaps();
  private aids!: AidView;
  private guide!: GuideView;
  private heroPanel!: HeroPanel;
  private signals!: SignalView;
  private secretView!: SecretView;
  private chestView!: ChestView;
  private readonly screams = new Screams();
  private shrineView!: ShrineView;
  private readonly ebbs = new EbbClock();
  private readonly talk = new VillageTalk();
  private village!: VillageView;
  private ghost!: GhostView;
  private signalButtons!: SignalButtons;
  private sharpness!: Sharpness;
  private oneBatch!: OneBatch;
  /** The colours the figures wear, by slot. */
  private readonly worn: number[] = [];
  /** In local play; online the server has it. */
  private ownName = "";
  private summary!: SummaryView;
  private trouble!: TroubleView;
  private camp!: CampView;
  private barrow!: BarrowView;
  private floorkeeper!: KeeperView;
  private help!: HelpView | PauseView;
  /** What the map shows, for the one in the pause. */
  private mapSight: MapSight | undefined;
  private party!: PartyList;
  private chat!: ChatView;
  /** Online only. It does nothing until the server offers voice chat. */
  private voice: Voice | undefined;
  private mic!: MicButton;
  /** At the names of those who are speaking. */
  private waves!: Phaser.GameObjects.Graphics;
  /** The story from the beginning, after it the two pages for a team, then the short one on entering. */
  private prologue!: Prologue;
  private prologueView!: PrologueView;
  private briefing!: Briefing;
  private briefingView!: BriefingView;
  private welcome!: Welcome;
  private welcomeView!: WelcomeView;
  private onboarding!: Onboarding;
  /** Another hero lies on the ground, in the picture. */
  private fallenNear = false;
  /** Shows where the practice leads. */
  private pointer!: Phaser.GameObjects.Graphics;
  private readonly keys = new HeldKeys();
  /** Seconds left of the own Stealth, over the hero. */
  private stealthTime!: Phaser.GameObjects.Text;
  /** Big words in the middle: down, or cleared. */
  private banner!: Phaser.GameObjects.Text;
  private readonly mouse = new MouseControl(TOUCH ? FINGER : 0);
  /** On a phone: the stick and the buttons, and what they are about to do, on the floor. */
  private hands: ThumbView | undefined;
  private aim: AimView | undefined;
  private overTicks = 0;
  /** Going on below the King, where no server says how. */
  private below = new Below();
  private hall!: HallRenderer;
  private quests!: QuestView;
  private readonly boss = new BossView();
  private readonly fight = new FightStart();
  private readonly numbers = new Numbers();
  private numbersView!: NumbersView;
  private readonly mercy = new MercyView();
  private readonly standIn = new StandInView(() => this.net?.back());
  /** Alone one is one's own team lead. */
  private readonly departing = new DepartView();
  private readonly intro = new IntroView(() => {
    if (!this.online) return () => skipIntro(this.world);
    return command && (() => command?.("skip"));
  });
  private gearNote!: Phaser.GameObjects.Text;
  private gearBefore: number[] | undefined;
  private gearOf: string | undefined;
  private gearFound: { before: readonly number[]; now: readonly number[] } | undefined;
  private gearUntil = 0;
  private gearNoteUp = GEAR_NOTE_UP.framed;
  /** 0, the surface, unless the address says otherwise on the dev server. */
  private firstLevel = 0;
  /** The walls the scenery was built from. */
  private laid: readonly boolean[] | undefined;
  /** Kept from the start, so that midnight changes nothing on the floor. */
  private readonly day = startDay();
  private botSlots: number[] = [];
  /** In the app for gamers: saves the run (savedRun.ts). */
  private keeper: RunKeeper | undefined;
  /** The app was left during the film of a boss: the pause opens when that is over. */
  private pauseDue = false;
  private readonly ways = new HeroWays();
  private online = false;
  private net: ClientNet | undefined;
  private audio!: GameAudio;
  private effects!: Effects;
  private unreachable = false;
  /** Out of the session for good: the game is hardly drawn any more. */
  private resting = false;

  constructor() {
    super("game");
  }

  preload(): void {
    watchThePicture(this.game.canvas);
    loading.say(FETCHING);
    loading.progress(0, FETCHING);
    preloadArt(this.load, (share) => loading.progress(share, FETCHING));
  }

  create(): void {
    this.loadSeconds = performance.now() / 1000;
    this.downloaded = downloadedMB();
    if (this.load.totalFailed > 0 && !COMPRESSED) {
      // Without it there would be holes in everything, or no game at all.
      loading.fail("Some pictures did not arrive", MISSING);
      // Not `scene.pause`: the scene is set running after this.
      this.update = () => {};
      this.game.loop.stop();
      return;
    }
    addStartPages(this);
    this.sharpness = new Sharpness(this);
    if (TOUCH) this.sharpness.limit(PHONE_MOST);
    this.oneBatch = new OneBatch(this);
    this.sharpness.sharp = !!measuring || read(browser, SHARP_STORE) !== "0";
    this.audio = new GameAudio();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.audio.dispose());
    // The stress test needs a dungeon floor; every other run starts on the surface.
    this.firstLevel = new URLSearchParams(window.location.search).has("stress") ? 1 : startFloor();
    const given = watching?.seed ?? startSeed();
    const seed = given !== undefined ? given >>> 0 : firstSeed(Date.now(), this.firstLevel);
    const kept = SOLO_APP ? takeChosen() : undefined;
    if (kept) this.below = kept.below;
    this.world =
      kept?.world ??
      watching?.newWorld(this.firstLevel, startPuzzle(), startQuests()) ??
      createWorld(seed, generateFloor(seed, this.firstLevel), startDifficulty());
    this.online = wantsOnline();
    followKeys(this.online);
    followFocus();
    this.chat = new ChatView((text) => this.net?.say(text));
    if (this.online) {
      joinFromAddress().then(
        (net) => {
          this.net = net;
          net.onIntervention = (boss) => this.mercy.show(boss);
          net.onNumbers = (rows) => this.numbers.add(rows, performance.now());
          net.onResumed = (floor) => this.mercy.resumed(floor);
          const code = codeIn(window.location.href)!;
          const camera = new PictureTaker(this, HUD_DEPTH - 2, (ticket, picture) =>
            sendPicture(code, ticket, picture),
          );
          net.onPicture = (ticket) => camera.ask(ticket);
          this.pictures = camera;
          net.onChat = (from, text) => this.chat.add(from, text, from.slot === net.slot);
          net.onChatRefused = (reason, text) => this.chat.refused(reason, text);
          net.onIdle = () => this.audio.play("revived", 0.5);
          net.onSignal = () => this.audio.play("revived", 0.5);
          // A ghost cannot fall: it only calls the others to it.
          this.signalButtons.show(hostKeyIn(window.location.href) ? ["here"] : undefined);
          const voice = new Voice({
            // The library is fetched only where there is voice chat.
            connect: async (...to) => (await import("./voiceLink")).connectVoice(...to),
            request: () => net.askVoice(),
            wanted: read(tab, MIC_STORE) === "1",
            remember: (on) => write(tab, MIC_STORE, on ? "1" : "0"),
          });
          this.voice = voice;
          net.onVoice = (url, token) => voice.offer(url, token);
          // Not from the drawing loop: a hidden tab draws nothing, and its microphone is live.
          net.onOut = (final) => (final ? voice.stop() : voice.pause());
          // For the end-to-end test; not in the built game.
          if (import.meta.env.DEV) Object.assign(window, { couchNet: net });
        },
        () => (this.unreachable = true),
      );
    } else if (kept) this.botSlots.push(...healersIn(kept.world));
    else if (!watching) {
      addHero(this.world, 0, startClass());
      catchUp(this.world, this.world.heroes[0]!);
      this.world.spawnPacks = true;
      this.world.intros = import.meta.env.DEV ? ALL_INTROS : FILMED;
      this.world.puzzle = startPuzzle();
      this.botSlots.push(...addHealers(this.world, startHealers()));
    }
    if (!this.online && !kept) this.world.quests = startQuests();
    // Alone on a phone nobody waits for anybody: a camp lasts as long as one likes.
    this.world.patient = TOUCH;

    // To look at any moment of a run from the console; not in the built game.
    if (import.meta.env.DEV) Object.assign(window, { couchScene: this });
    this.scenery = new Scenery(this);
    const params = new URLSearchParams(window.location.search);
    this.chosen = params.get("lights") === "off";
    this.scenery.setLit(!this.chosen);
    this.stress = !this.online && (params.has("stress") || !!measuring);
    if (measuring) this.startMeasuring();
    else if (this.stress) this.fillRoom();
    if (this.online && wantsFigures()) {
      this.figures = new Figures(() => machine(this, this.loadSeconds, this.downloaded));
    }
    this.events.on(Phaser.Scenes.Events.PRE_UPDATE, () => (this.frameStart = performance.now()));
    this.game.events.on(Phaser.Core.Events.POST_RENDER, () => {
      drawn();
      this.workMs += (performance.now() - this.frameStart - this.workMs) * 0.05;
    });

    const lit = (): boolean => this.scenery.lit;
    const { possible } = this.scenery;
    this.gather = new RingView(this, FLOOR_DEPTH + 1, lit, possible);
    this.revives = new RingView(this, MARK_DEPTH + 0.02, lit, possible);
    const sign = (color: string): Phaser.GameObjects.Text =>
      this.add
        .text(0, 0, "", {
          fontFamily: FONT,
          fontStyle: "bold",
          fontSize: "18px",
          color,
          align: "center",
          stroke: "#000000",
          strokeThickness: 4,
        })
        .setOrigin(0.5, 0)
        .setDepth(HUD_DEPTH - 1)
        .setVisible(false);
    this.signs = { up: sign("#ffe2a8"), down: sign("#d2ff9a") };
    this.rings = this.add.graphics().setDepth(MARK_DEPTH);
    this.plights = new PlightView(this, lit, possible, (g) => this.oneBatch.join(g));
    this.enemies = new EnemyRenderer(this, this.scenery, this.plights, MARK_DEPTH + 1);
    this.marks = !measuring && switchedOn(browser, MARKS_STORE);
    this.gear = new HeroGear(this, this.scenery);
    for (let slot = 0; slot < MAX_PLAYERS; slot++) {
      // Until it is known who this is, and their picture is there (drawHero).
      const body = this.scenery.figure("shade", HERO_GLOW, 0.6, ATLAS).setVisible(false);
      this.bodies.push(body);
      this.gear.add(body);
      const color = colorOf(slot);
      this.cloths.push(
        this.scenery.cloth("shade", HERO_GLOW, ATLAS).setTint(color).setVisible(false),
      );
      this.aims.push(this.oneBatch.join(this.add.graphics()));
    }
    this.minimap = new Minimap(this, MINIMAP_X, MINIMAP_Y, HUD_DEPTH);
    for (let slot = 0; slot <= HOST_SLOT; slot++) {
      // Online the roster replaces this with the name the player typed.
      const name = this.add
        .text(0, 0, `Player ${slot + 1}`, {
          fontFamily: FONT,
          fontStyle: "bold",
          fontSize: "18px",
          color: "#ffffff",
          stroke: "#000000",
          strokeThickness: 4,
        })
        .setOrigin(0.5, 1)
        .setVisible(false);
      this.names.push(name);
    }
    const scout = new URLSearchParams(location.search).has("scout") && import.meta.env.DEV;
    this.loot = new LootView(
      this,
      () => this.scenery.lit,
      scout,
      (image, on, wide) => this.scenery.stand(image, wide, on),
    );
    this.hud = new Hud((button) => {
      this.net?.back();
      this.mouse.use(button);
    });
    if (TOUCH) {
      this.hands = new ThumbView({
        tap: (at) => this.tapRoom(at),
        mend: (slot) => this.mendRow(this.friends().find((f) => f.id === slot)),
        press: () => this.audio.play("press", 0.6),
      });
      this.aim = new AimView(this, MARK_DEPTH + 1.5, HUD_DEPTH - 2);
    }
    this.effects = new Effects(this, () => this.scenery.lit);
    this.missiles = new MissileRenderer(this, () => this.scenery.lit);
    this.aids = new AidView(this);
    this.guide = new GuideView();
    // Over the map: an arrow up and to the right would be hidden under it.
    this.signals = new SignalView(this, HUD_DEPTH + 2);
    this.secretView = new SecretView(
      this,
      () => this.scenery.lit,
      (image, on) => this.scenery.stand(image, 0.6, on),
    );
    this.chestView = new ChestView(
      this,
      () => this.scenery.lit,
      (image, on) => this.scenery.stand(image, 1, on),
      HUD_DEPTH - 1,
      (slot) => this.nameOf(slot),
    );
    this.shrineView = new ShrineView(
      this,
      () => this.scenery.lit,
      (image, on) => this.scenery.stand(image, 0.9, on),
      this.scenery.possible,
    );
    this.village = new VillageView(this, HUD_DEPTH - 1);
    this.ghost = new GhostView(this, this.scenery);
    this.signalButtons = new SignalButtons((signal, on) => this.net?.signal(signal, on));
    this.heroPanel = new HeroPanel(
      (name) => this.rename(name),
      (heroClass) => this.chooseClass(heroClass),
      (color) => this.chooseColor(color),
    );
    if (!this.online) {
      this.ownName = nameIn(browser);
      setOwnColor(watching ? 0 : (wishedColor() ?? 0));
    }
    this.numbers.on = switchedOn(browser, NUMBERS_STORE);
    this.numbersView = new NumbersView(this, HUD_DEPTH - 3);
    this.mouse.auto = switchedOn(browser, AUTO_STORE);
    // A phone has no mouse, whatever a computer has kept.
    if (!TOUCH) {
      this.mouse.leftSkill = buttonSkill(read(browser, BUTTON_STORE.left));
      this.mouse.rightChoice = buttonSkill(read(browser, BUTTON_STORE.right));
    }
    this.party = new PartyList((slot) => {
      if (watching) watching.follow(slot);
      else this.mendRow(this.friends().find((f) => f.id === slot));
    });
    this.onboarding = new Onboarding(
      !watching && !this.stress,
      !!kept,
      TOUCH ? { left: () => !!this.hands?.leftHanded, healers: this.botSlots.length } : undefined,
    );
    this.prologue = new Prologue(read(tab, PROLOGUE_STORE), (run) =>
      write(tab, PROLOGUE_STORE, run),
    );
    if (kept) this.prologue.resume();
    this.prologueView = new PrologueView(() => this.prologue.close());
    this.briefing = new Briefing(read(tab, BRIEFING_STORE), (run) =>
      write(tab, BRIEFING_STORE, run),
    );
    this.briefingView = new BriefingView({
      skip: () => this.briefing.skip(),
      back: () => this.briefing.back(),
      next: () => this.briefing.next(),
    });
    if (this.online && !TOUCH) this.briefingView.prepare();
    // Not over a film, nor in the middle of a run that goes on.
    const due = !watching && !this.stress && !kept && read(browser, WELCOME_STORE) !== "1";
    this.welcome = new Welcome(due, () => write(browser, WELCOME_STORE, "1"));
    this.welcomeView = new WelcomeView(() => this.welcome.close());
    this.pointer = this.add
      .graphics()
      .setDepth(HUD_DEPTH - 2)
      .fillStyle(POINTER_COLOR)
      .lineStyle(3, 0x0a080b)
      .fillPoints(POINTER, true)
      .strokePoints(POINTER, true, true)
      .setVisible(false);
    this.help = this.helpPanel();
    this.mic = new MicButton(() => this.voice);
    this.waves = this.add.graphics().setDepth(HUD_DEPTH - 2);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.voice?.stop());
    this.summary = new SummaryView(
      TOUCH
        ? {
            "Play again": () => (this.overTicks = RESTART_TICKS),
            // The page asks again: the address has the choice of now.
            [SOLO_APP ? "Back to the start" : "Change class, healers or floor"]: () =>
              window.location.reload(),
          }
        : {},
      { decide: (yes) => this.goBelow(yes), again: () => this.againBelow() },
    );
    this.trouble = new TroubleView();
    this.camp = new CampView((index) => this.chooseBoon(index));
    this.barrow = new BarrowView((act, ware, target) => this.shop(act, ware, target));
    this.floorkeeper = new KeeperView(
      this,
      () => this.scenery.lit,
      (image, on) => this.scenery.stand(image, 0.9, on),
      HUD_DEPTH - 1,
      (act, ware) => this.shop(act, ware, MAP_FOR),
    );
    this.stealthTime = this.add
      .text(0, 0, "", {
        fontFamily: FONT,
        fontStyle: "bold",
        fontSize: "20px",
        color: "#d9b8ff",
        stroke: "#000000",
        strokeThickness: 4,
      })
      .setOrigin(0.5, 1)
      .setDepth(HUD_DEPTH - 1)
      .setVisible(false);

    this.banner = this.add
      .text(SCREEN_WIDTH / 2, SCREEN_HEIGHT / 4, "", {
        fontFamily: FONT,
        fontStyle: "bold",
        fontSize: "36px",
        color: "#ffffff",
        stroke: "#000000",
        strokeThickness: 6,
        align: "center",
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(HUD_DEPTH);
    this.hall = new HallRenderer(this, () => this.scenery.lit);
    this.quests = new QuestView(
      this,
      () => this.scenery.lit,
      (image, on) => this.scenery.stand(image, 0.8, on),
      (quest) => this.followQuest(quest),
      (sound, gain) => this.audio.play(sound, gain),
      this.scenery.possible,
    );
    this.gearNote = this.add
      .text(SCREEN_WIDTH / 2, 0, "", {
        fontFamily: FONT,
        fontStyle: "bold",
        fontSize: "19px",
        color: "#ffffff",
        backgroundColor: "#1a1316e8",
        padding: { x: 12, y: 8 },
        align: "center",
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(HUD_DEPTH)
      .setVisible(false);
    if (!measuring) this.listenForKeys();
    if (!watching && !measuring && !TOUCH) this.listenForMouse();
    page.onChange = () => this.fitPage();
    this.fitPage();
    this.keepRun(!!kept);
    this.input.mouse?.disableContextMenu();
  }

  /** The app for gamers saves the run by itself; one that goes on waits behind the pause. */
  private keepRun(goesOn: boolean): void {
    // Asked in here, so that the game's own build leaves all of it out.
    if (!SOLO_APP) return;
    const keeper = (this.keeper = new RunKeeper(this.firstLevel, goesOn, this.below));
    const pause = (): void => {
      if (this.over()) return;
      // The film of a boss lies over the pause, and nothing can happen to anybody in it.
      if (this.introState()) this.pauseDue = true;
      else this.help.toggle(true);
    };
    this.help.onOpen = () => keeper.save(this.world);
    whenLeft(() => {
      pause();
      keeper.save(this.world);
    });
    if (goesOn) pause();
    gate.ways = {
      shuts: () => keeper.save(this.world),
      leave: () => {
        const kept = keeper.save(this.world);
        if (kept) window.location.reload();
        return kept;
      },
    };
  }

  /** The play area has moved or has another size: the pointer and the pixels follow. */
  private fitPage(): void {
    // A refresh alone goes by the size the page had before.
    this.scale.getParentBounds();
    this.scale.refresh();
    const { around, width } = page.frame;
    this.guide.fit(around === "both" || (around === "none" && width >= SCREEN_WIDTH));
    const { covered, framed, thumbs } = GEAR_NOTE_UP;
    this.gearNoteUp = TOUCH ? thumbs : around === "none" ? covered : framed;
    this.meter.reset();
    if (!SOLO_APP) return;
    // The window of the app has any shape, and what is fixed to the screen goes with it.
    this.minimap.moveTo(minimapX());
    this.banner.setPosition(SCREEN_WIDTH / 2, SCREEN_HEIGHT / 4);
    this.gearNote.setX(SCREEN_WIDTH / 2);
  }

  private toggleAuto(): void {
    this.mouse.auto = !this.mouse.auto;
    write(browser, AUTO_STORE, this.mouse.auto ? "1" : "0");
  }

  private nextButtonSkill(button: MouseButton): void {
    const field = button === "left" ? "leftSkill" : "rightChoice";
    // From what the button does now, so that the right one has no step that changes nothing.
    this.mouse[field] = nextSkill(button === "left" ? this.mouse.leftSkill : this.mouse.rightSkill);
    write(browser, BUTTON_STORE[button], keptAs(this.mouse[field]));
  }

  private rename(name: string): void {
    rememberName(browser, name);
    if (this.online) {
      // A reload of this tab joins with the tab's own name.
      rememberName(tab, name);
      this.net?.changeProfile({ name });
    } else this.ownName = name;
  }

  private chooseColor(color: number): void {
    rememberColor(color);
    if (this.online) this.net?.changeProfile({ color });
    else setOwnColor(color);
  }

  /** Once per frame: whose colour is which, on the figures and in the panel. */
  private showProfile(): void {
    const roster = this.net?.roster ?? [];
    setColors(roster);
    this.bodies.forEach((_, slot) => {
      const color = colorOf(slot);
      if (this.worn[slot] === color) return;
      this.worn[slot] = color;
      this.cloths[slot]?.setTint(color);
    });
    const slot = this.ownSlot();
    const heroClass =
      this.room().level === 0 && !this.stress && !watching ? this.ownClass() : undefined;
    const taken = new Map(
      roster.filter((p) => p.slot !== slot && p.slot !== HOST_SLOT).map((p) => [p.color, p.name]),
    );
    this.heroPanel.show(
      heroClass === undefined || slot === undefined
        ? undefined
        : { name: this.nameOf(slot), heroClass, color: colorIndex(slot) },
      taken,
    );
    this.guide.show(heroClass);
  }

  private toggleSharp(): void {
    this.sharpness.sharp = !this.sharpness.sharp;
    write(browser, SHARP_STORE, this.sharpness.sharp ? "1" : "0");
    this.meter.reset();
  }

  /** In the hall of all four bosses they are shown whatever is chosen. */
  private marksState(): string {
    return this.room().level === CASTING_HALL ? "always on here" : onOff(this.marks);
  }

  private toggleMarks(): void {
    // Nothing to be seen would change, so nothing is changed.
    if (this.room().level === CASTING_HALL) return;
    this.marks = !this.marks;
    write(browser, MARKS_STORE, this.marks ? "1" : "0");
  }

  /** For the help and for the pause of a phone. */
  private readonly musicRow = {
    name: MUSIC_NAME,
    state: () => volumeWords(this.audio.musicVolume),
    toggle: () => this.audio.nextMusicVolume(),
  };

  /** For the help and for the pause of a phone. */
  private readonly numbersRow = {
    name: NUMBERS_NAME,
    state: () => onOff(this.numbers.on),
    toggle: () => {
      this.numbers.on = !this.numbers.on;
      write(browser, NUMBERS_STORE, this.numbers.on ? "1" : "0");
    },
  };

  private toggleLights(): void {
    this.chosen = true;
    // Who asks for the light gets all of it.
    this.oneBatch.lightFrom("exact");
    this.scenery.setLit(!this.scenery.lit);
    this.meter.reset();
  }

  /** On a phone: what the pause has instead of the help. */
  private pausePanel(): PauseView {
    return new PauseView({
      controls: controlRows({
        name: "Left-handed",
        state: () => onOff(!!this.hands?.leftHanded),
        toggle: () => this.hands?.switchHands(),
      }),
      picture: [
        {
          name: "Sound",
          state: () => onOff(!this.audio.muted),
          toggle: () => this.audio.toggleMute(),
        },
        this.musicRow,
        LARGER_TEXT,
        {
          name: "Attack warnings on the floor",
          state: () => this.marksState(),
          toggle: () => this.toggleMarks(),
        },
        this.numbersRow,
        {
          name: "Sharp picture",
          state: () => onOff(this.sharpness.sharp),
          toggle: () => this.toggleSharp(),
        },
        {
          name: "Lighting",
          state: () => onOff(this.scenery.lit),
          toggle: () => this.toggleLights(),
        },
        STORY_LANGUAGE,
      ],
      leave: SOLO_APP
        ? {
            name: "Save and leave",
            state: () => (this.keeper?.failed ? "The device did not take the save" : ""),
            // The start screen offers to go on.
            toggle: () => {
              if (this.keeper?.save(this.world)) window.location.reload();
            },
          }
        : {
            name: "Change class, healers or floor",
            state: () => "",
            // The address has the choice of now: the page asks again.
            toggle: () => window.location.reload(),
          },
      mayLeave: () => !SOLO_APP || !this.over(),
      standing: () => this.standing(),
      map: () => this.mapSight,
    });
  }

  /** For the pause: how the healers are, and what the hero has learned. */
  private standing(): Standing | undefined {
    const own = this.localHero;
    if (!own) return undefined;
    return {
      heroClass: own.heroClass,
      healers: this.heroViews()
        .filter(({ slot }) => slot !== own.slot)
        .map((hero) => ({ ...faceOf(hero, undefined), most: hero.most })),
      learned: boonList(own.boons, "learned"),
    };
  }

  private helpPanel(): HelpView | PauseView {
    // Asked in here, so that the app has nothing of the help.
    if (SOLO_APP || TOUCH) return this.pausePanel();
    const surface = (): boolean => this.room().level === 0 && this.ownClass() !== undefined;
    return new HelpView(
      [
        {
          key: "auto",
          name: "Auto-attack",
          state: () => onOff(this.mouse.auto),
          toggle: () => this.toggleAuto(),
        },
        ...(["left", "right"] as const).map((button) => ({
          name: BUTTON_NAME[button],
          state: () => {
            const choice = button === "left" ? this.mouse.leftSkill : this.mouse.rightChoice;
            return buttonWords(button, choice, this.ownClass() ?? HeroClass.Warrior);
          },
          toggle: () => this.nextButtonSkill(button),
          shown: () => this.ownClass() !== undefined,
        })),
        {
          key: "marks",
          name: "Attack warnings on the floor",
          state: () => this.marksState(),
          toggle: () => this.toggleMarks(),
        },
        this.numbersRow,
        {
          key: "sound",
          name: "Sound",
          state: () => onOff(!this.audio.muted),
          toggle: () => this.audio.toggleMute(),
        },
        this.musicRow,
        {
          key: "voice",
          name: "Microphone",
          state: () => (this.voice ? this.voice.microphone : "off"),
          toggle: () => this.voice?.toggle(),
          shown: () => !!this.voice?.available,
        },
        {
          key: "lights",
          name: "Lighting",
          state: () => onOff(this.scenery.lit),
          toggle: () => this.toggleLights(),
        },
        {
          name: "Play area",
          state: () => page.name,
          toggle: () => page.next(),
        },
        {
          name: "Sharp picture",
          state: () => onOff(this.sharpness.sharp),
          toggle: () => this.toggleSharp(),
        },
        {
          name: "Story and quest text",
          state: () => LANGUAGES[language()],
          toggle: switchLanguage,
        },
        {
          name: "About the classes",
          state: () => (this.guide.visible ? "shown" : "hidden"),
          toggle: () => this.guide.toggle(),
          shown: () => surface(),
        },
        {
          name: "What to do",
          state: () => "",
          toggle: () => {
            this.welcome.again(this.room().level);
            this.help.toggle(false);
          },
          shown: () => !watching && !this.stress && !this.net?.isHost,
        },
        {
          name: "How it all began",
          state: () => "",
          toggle: () => {
            this.prologue.again();
            this.help.toggle(false);
          },
          shown: () => !watching && !this.stress && !this.net?.isHost,
        },
        ...(["screen", "classes"] as const).map((page) => ({
          name: { screen: "Your screen", classes: "Nobody does this alone" }[page],
          state: () => "",
          toggle: () => {
            this.briefing.again(page);
            this.help.toggle(false);
          },
          // Alone there is neither chat nor microphone.
          shown: () =>
            !watching && !this.stress && !this.net?.isHost && (this.online || page === "classes"),
        })),
        {
          name: "Practice again",
          state: () => onOff(this.onboarding.practising),
          toggle: () => {
            this.onboarding.toggle();
            // The card is behind the help.
            if (this.onboarding.practising) this.help.toggle(false);
          },
          shown: () => !watching && !this.stress,
        },
      ],
      !this.online,
    );
  }

  /** Nine wandering bots and a hundred enemies around the spawn. */
  private fillRoom(): void {
    this.world.spawnPacks = false;
    for (let i = 1; i < MAX_PLAYERS; i++) this.botSlots.push(addHero(this.world));
    const { spawn } = this.world.room;
    for (let i = 0; i < 100; i++) {
      const type = ((i % 3) + 1) as 1 | 2 | 3;
      const [x, y] = [spawn.x - 160 + (i % 10) * 40, spawn.y - 260 + (i / 10) * 30];
      addEnemy(this.world, type, x, y, 100, i % 14 === 0);
    }
  }

  private startMeasuring(): void {
    const { possible } = this.scenery;
    let run: Run;
    if (wantsWhy()) {
      const why = new Run(whyParts(possible, this.sharpness.scale), WHY_TIMES);
      this.why = { run: why, probe: new WhyProbe(this, this.sharpness, this.oneBatch, why) };
      run = why;
    } else run = new Run(wantsHall() ? hallParts(possible) : parts(possible));
    this.measured = run;
    // The parts say how it is drawn, not the frame meter.
    this.chosen = true;
    // Three minutes of a fight that nobody plays would only disturb the office.
    this.audio.muted = true;
    this.world = measuredWorld(run.part!.floor);
    this.scenery.setLit(run.part!.lit);
    document.addEventListener("visibilitychange", () => run.again());
  }

  /** Once a frame in `?measure`: on to the next part, or to the result. */
  private measure(run: Run, view: MeasureView): void {
    const { part } = run;
    if (!part) return;
    run.frame(this.game.loop.rawDelta, hasFloor(this, part.floor), artIsLoading());
    if (run.stuck) {
      view.stuck(part.floor);
      return;
    }
    view.show(run);
    const next = run.part;
    if (!next) {
      void this.endMeasuring(run, view);
      return;
    }
    if (next.floor !== part.floor || run.starts !== this.measuredStart) {
      this.measuredStart = run.starts;
      this.world = measuredWorld(next.floor);
      this.accumulator = 0;
    }
    if (next === part) return;
    this.scenery.setLit(next.lit);
    this.why?.probe.apply(this.why.run.part!.cuts);
  }

  private async endMeasuring(run: Run, view: MeasureView): Promise<void> {
    this.why?.probe.apply([]);
    // Before the page changes: the size of the game is in it.
    const about = await machine(this, this.loadSeconds, this.downloaded);
    // Nothing is drawn any more, so what is left is the pace of browser and screen.
    this.update = () => {};
    this.game.loop.stop();
    view.finishing();
    const now = { ...about, pace: await emptyPace() };
    if (this.why) view.why(this.why.run, this.why.probe.costs, now);
    else view.result(run, now);
  }

  private addBot(): void {
    const party = this.world.heroes.flatMap((h) => (h ? [h.heroClass] : []));
    const slot = addHero(this.world, undefined, neededClass(party, this.world.seed));
    if (slot === -1) return;
    catchUp(this.world, this.world.heroes[slot]!);
    this.botSlots.push(slot);
  }

  private listenForKeys(): void {
    // Physical key codes, so WASD sits in the same place on QWERTZ and AZERTY keyboards.
    const down = (event: KeyboardEvent): void => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.code === "Escape" && !event.isComposing) leaveFocus();
      // Typing a name or a message must not move the hero, nor work any other key.
      if (isTyping(event.target)) {
        this.keys.spend(event.code);
        return;
      }
      if (watching?.key(event)) return;
      if (isPressing(event.target, event.code)) {
        this.keys.spend(event.code);
        return;
      }
      if (!event.shiftKey) keyMap.typed(event.code, event.key);
      const card = Number(/^Digit(\d)$/.exec(event.code)?.[1] ?? NaN);
      const picks = card >= 0 && this.campState() !== undefined;
      // Scrolling, or the search that Firefox opens with / and '.
      if (picks || keyMap.actionOf(event.code)) event.preventDefault();
      // A fresh press of a key of the game; one still held from before does not count.
      if (isGameKey(event.code) && !event.repeat) this.net?.back();
      if (picks) {
        this.keys.spend(event.code);
        if (event.repeat) return;
        if (card === 0) this.shop("done", -1, -1);
        else if (card <= 3) this.chooseBoon(card - 1);
        else this.barrow.key(card - 4);
        return;
      }
      if (!this.keys.down(event.code, event.repeat) || event.repeat) return;
      if (event.code === "Escape") {
        this.help.toggle(false);
        this.chat.close();
        return;
      }
      switch (keyMap.actionOf(event.code)) {
        case "marks":
          return this.toggleMarks();
        case "auto":
          return this.toggleAuto();
        case "help":
          return this.help.toggle();
        case "close":
          // Only what can be seen: what waits behind the help or a film is not meant.
          if (this.prologue.close() || this.quests.closeBox()) return;
          if (this.briefing.next()) return;
          if (!this.welcomeView.shown || !this.welcome.close()) this.onboarding.skip();
          return;
        case "lights":
          return this.toggleLights();
        case "here":
          return this.signalButtons.press("here");
        case "rescue":
          return this.signalButtons.press("help");
        case "voice":
          return this.voice?.toggle();
        case "write":
          return this.chat.write();
        case "again":
          this.overTicks = RESTART_TICKS;
          return;
        case "bot":
          return this.addBot();
        case "unbot": {
          const slot = this.botSlots.pop();
          if (slot !== undefined) removeHero(this.world, slot);
        }
      }
    };
    const up = (event: KeyboardEvent): void => this.keys.up(event.code);
    // A key released while the tab has no focus sends no keyup.
    const blur = (): void => {
      this.keys.clear();
      this.mouse.stop();
    };
    // Whoever starts to type stands still, also with a key or the mouse still held.
    const focus = (event: FocusEvent): void => {
      if (isTyping(event.target)) blur();
    };
    // Phaser stops the canvas from taking focus, so a click on the game gives it back.
    this.game.canvas.addEventListener("pointerdown", (event) => {
      // Steering with the button held goes on beside the play area.
      this.game.canvas.setPointerCapture(event.pointerId);
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    });
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    window.addEventListener("focusin", focus);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      window.removeEventListener("focusin", focus);
    });
  }

  override update(time: number, deltaMs: number): void {
    // The real time since the last frame: Phaser smooths and caps the delta it passes in.
    if (document.visibilityState === "visible") this.meter.add(this.game.loop.rawDelta);
    if (!this.chosen && this.scenery.lit && this.meter.tooSlow()) {
      // The cheaper light first, which hardly shows, then fewer pixels: the light is worth more.
      const asked = read(browser, SHARP_STORE) === "1";
      if (!this.oneBatch.cheap && this.oneBatch.lightFrom("small")) {
        console.info("too slow: the light is worked out at a quarter of the size");
      } else if (this.sharpness.sharp && !asked) this.sharpness.sharp = false;
      else this.scenery.setLit(false);
      this.struggled = true;
      this.meter.reset();
    }
    this.tellHealth();
    if (this.measured && measuring) this.measure(this.measured, measuring);
    this.showFigures();
    // Fixed-step simulation; clamp the backlog so a background tab does not spiral.
    const pace = watching?.pace(this.world) ?? 1;
    // The measured fight goes by the clock its parts go by.
    const passed = measuring ? this.game.loop.rawDelta : deltaMs;
    this.accumulator = Math.min(this.accumulator + (passed / 1000) * pace, 0.25 * pace);
    // Alone on a phone the game waits: while it is held upright, behind the help and the first page.
    // Not while the intro itself waits for something in the game, which then would never end.
    const reads = this.prologue.open ? this.prologue.shown : this.welcome.open;
    if (upright() || (TOUCH && (this.help.open || reads))) this.accumulator = 0;
    const begun = performance.now();
    while (this.accumulator >= TICK_SECONDS) {
      // The one way to every tick, so nothing of what has to be bought is played before that.
      if (SOLO_APP && gate.holds(this.world)) {
        this.accumulator = 0;
        break;
      }
      // Before the first tick of the fight, also where the film ends within a frame.
      if (this.pauseDue && !this.introState()) {
        this.pauseDue = false;
        this.help.toggle(true);
        this.accumulator = 0;
        break;
      }
      if (this.online && this.net?.bot) {
        this.mouse.stop();
        this.net.sendInput({ stickX: 0, stickY: 0, buttons: 0 });
      } else if (this.online) this.net?.sendInput(this.ownInput(this.net.own));
      else {
        this.localHero!.loading = this.hallMissing();
        if (watching) watching.step(this.world);
        else {
          if (!this.stress) this.world.felt ??= [];
          this.below.step(this.world);
          step(this.world, this.collectInputs());
          this.numbers.add(feltBy(takeFelt(this.world), 0), performance.now());
        }
        this.restartWhenOver();
      }
      // Nobody falls while frame time is measured.
      if (measuring) keepStanding(this.world);
      else if (this.stress)
        for (const hero of this.world.heroes) if (hero) hero.health = maxHealth(hero);
      this.accumulator -= TICK_SECONDS;
      // Eight times the speed is more than some computers can do: then as fast as it goes.
      if (watching && performance.now() - begun > WATCH_BUDGET_MS) this.accumulator = 0;
    }
    this.why?.probe.fought(performance.now() - begun);
    this.keeper?.follow(this.world);
    if (SOLO_APP) gate.follow(this.world);
    this.draw(time);
    this.drawOnboarding(time);
    if (this.net && loadsOnArrival(this.net.room.level) && !this.hallMissing())
      this.net.tellLoaded();
  }

  /** Told once a dungeon floor has been drawn for a while in a tab that is looked at. */
  private healthAt = 0;
  private tellHealth(): void {
    if (!this.net || this.room().level === 0 || document.visibilityState !== "visible") {
      this.healthAt = 0;
      return;
    }
    this.healthAt ||= performance.now() + HEALTH_AFTER_MS;
    if (performance.now() < this.healthAt || !this.meter.stats()) return;
    this.net.tellHealth(this.loadSeconds, this.struggled || this.meter.tooSlow());
  }

  private showFigures(): void {
    const { figures, net, scenery, sharpness } = this;
    if (!figures || !net) return;
    const floor = this.room().level ?? 0;
    const ready = net.status === "playing" && net.phase === "running" && hasFloor(this, floor);
    figures.frame(this.game.loop.rawDelta, ready, floor, scenery.lit, sharpness.sharp);
  }

  /** The party waits for everybody here (`loadsOnArrival`), and this computer is still loading. */
  private hallMissing(): boolean {
    const { level } = this.room();
    return level !== undefined && loadsOnArrival(level) && !hasFloor(this, level);
  }

  /** Seconds until the party goes down to the last hall, and those the hall waits at most. */
  private departState(): Departing {
    const { net, online } = this;
    if (this.over() || (online && net?.status !== "playing")) return { depart: 0, load: 0 };
    const { departTicks, loadTicks } = this.world;
    const left = (until = 0): number => (until ? Math.max(until - net!.timerTick(), 1) : 0);
    const [depart, load] = online
      ? [left(net?.floor?.depart), left(net?.floor?.load)]
      : [departTicks, loadTicks];
    return {
      depart: Math.ceil(depart / TICK_RATE),
      load: this.campState() ? 0 : Math.ceil(load / TICK_RATE),
    };
  }

  /** Local play has no team lead to restart a run that is over. */
  private restartWhenOver(): void {
    // Neither before the player has chosen, nor from under who may try the hall once more.
    const asked = this.offeredHere();
    if (this.world.result === RunResult.None || asked) this.overTicks = 0;
    // Whoever has watched a run to its good end may look at it for as long as they like.
    else if (!watching || this.world.result === RunResult.Wiped) this.overTicks++;
    // On a phone only the button starts anew (RESTART_TICKS at once).
    const waits = TOUCH || this.below.canReturn(this.world);
    if (waits && this.overTicks < RESTART_TICKS) this.overTicks = 0;
    if (this.overTicks < RESTART_TICKS) return;
    this.overTicks = 0;
    const seed = (this.world.seed + RUN_STEP) >>> 0;
    const old = this.world;
    this.world = createWorld(seed, generateFloor(seed, this.firstLevel), old.difficulty);
    this.world.spawnPacks = old.spawnPacks;
    this.world.intros = old.intros;
    this.world.puzzle = old.puzzle;
    this.world.quests = old.quests;
    this.world.patient = old.patient;
    for (const hero of old.heroes) {
      if (!hero) continue;
      addHero(this.world, hero.slot, hero.heroClass);
      catchUp(this.world, this.world.heroes[hero.slot]!);
    }
  }

  /** Alone, with the King beaten: it is this player's to say whether it goes on. */
  private offeredHere(): boolean {
    return !this.online && !watching && !this.stress && this.below.offered(this.world);
  }

  /** "Go down", or not: a vote in a session, and decided at once where one plays alone. */
  private goBelow(yes: boolean): void {
    if (this.online) this.net?.deeper(yes);
    else if (!this.offeredHere()) return;
    else if (yes) this.below.go(this.world);
    else this.below.stay(this.world);
  }

  /** In a session that is the team lead's. */
  private againBelow(): void {
    if (this.online || !this.below.canReturn(this.world)) return;
    this.world = this.below.again(this.world);
    this.accumulator = 0;
  }

  /** The offer as the end screen shows it. */
  private offerSight(): OfferScreen | undefined {
    if (this.offeredHere()) return offerScreen();
    const { net } = this;
    if (SOLO_APP || !net?.offer || net.status !== "playing" || !this.over()) return undefined;
    const { yes, needed, voters, own } = net.offer;
    return offerScreen({
      ...{ needed, voters, own, seconds: net.offerFor(), left: net.secondsLeft() },
      ...{ yes: yes.map((slot) => this.nameOf(slot)), host: net.isHost },
      paused: net.phase === "paused",
    });
  }

  /** The floor as it is now: the local world's, or the one the server named. */
  private room(): Room {
    return this.online ? (this.net?.room ?? ARENA) : this.world.room;
  }

  /** In local play: the own hero, or the one being watched. */
  private get localHero(): Hero | undefined {
    return this.world.heroes[watching?.slot ?? 0];
  }

  private ownClass(): HeroClassValue | undefined {
    if (!this.online) return this.localHero?.heroClass;
    if (this.net?.isHost) return undefined;
    return this.net?.own ? this.net.heroClass : undefined;
  }

  /** The simulation or the server refuses it below the surface. */
  private chooseClass(heroClass: HeroClassValue): void {
    if (this.online) this.net?.chooseClass(heroClass);
    else chooseClass(this.world, 0, heroClass);
  }

  private chooseBoon(index: number): void {
    if (this.online) this.net?.chooseBoon(index);
    else if (!watching) pickBoon(this.world, 0, index);
  }

  private shop(act: ShopAct, ware: number, target: number): void {
    if (this.online) this.net?.shop(act, ware, target);
    else if (watching) return;
    else if (act === "done") doneShopping(this.world, 0);
    else if (act === "propose") propose(this.world, 0, ware, target);
    else vote(this.world, 0, ware, target, act === "yes");
  }

  /** What the merchant has, and what this floor's camp has bought. */
  private shopView(): ShopView | undefined {
    const nameOf = (slot: number): string => this.nameOf(slot);
    if (!this.online) {
      const { gold, heroes } = this.world;
      const party = heroes.flatMap((h) => (h ? [h.slot] : []));
      const shop = shopState(this.world);
      // Nobody pays for the map of a floor that has to be bought first.
      if (SOLO_APP && gate.locks((this.room().level ?? 0) + 1))
        shop.offers = shop.offers.filter(([ware]) => ware !== Ware.NextMap);
      return { shop, gold, own: watching?.slot ?? 0, party, nameOf };
    }
    const { floor, slot, roster } = this.net ?? {};
    if (!floor || slot === undefined) return undefined;
    const party = roster!.map((p) => p.slot).filter((p) => p !== HOST_SLOT);
    return { shop: floor.shop, gold: floor.gold, own: slot, party, nameOf };
  }

  /** Where the floorkeeper stands now: on a boss's floor only once the stairs are free. */
  private keeperPlace(): Point | undefined {
    return this.exitOpen() || this.cleared() ? keeperSpot(this.room()) : undefined;
  }

  /** The map shows what is still to do for the quests. */
  private questsTold(): boolean {
    return this.online ? (this.net?.questsHinted ?? false) : questsHinted(this.world);
  }

  private floorMapped(): boolean {
    return this.online ? (this.net?.floorMapped ?? false) : hasFloorMap(this.world);
  }

  /** Those with a name on them, from the floor's secret and its boss. */
  private chests(): readonly ChestRow[] {
    if (this.online) return this.net?.floor?.chests ?? [];
    return this.world.chests.map(({ x, y, owner, opened }) => [x, y, owner, opened ? 1 : 0]);
  }

  /** All that lies on the floor, whoever it is for. */
  private dropsLeft(): (Point & { kind: Drop["kind"] })[] {
    if (!this.online) return this.world.drops;
    return (this.net?.floor?.drops ?? []).map(([x, y, kind]) => ({
      x,
      y,
      kind: kind as Drop["kind"],
    }));
  }

  /** What he has to say to the own hero; undefined for who only looks on. */
  private keeperSight(sight: QuestSight | undefined): KeeperSight | undefined {
    const at = this.keeperPlace();
    const view = this.shopView();
    if (!at || !view || !sight?.own || this.cleared() || this.campState()) return undefined;
    const { room, quest, beaten, own, able } = sight;
    const secrets = this.online ? this.net?.secrets : secretProgress(this.world);
    const shrines = this.online
      ? this.net?.shrines
      : { count: this.world.shrineCount, used: this.world.shrineUsed[room.level ?? 0] ?? 0 };
    return {
      ...view,
      left: whatIsLeft({
        ...{ room, quest, beaten, drops: this.dropsLeft() },
        found: secrets?.found ?? 0,
        shrines: shrines ?? { count: 0, used: 0 },
      }),
      near: able.includes(own.slot) && Math.hypot(own.x - at.x, own.y - at.y) <= KEEPER_RADIUS,
      mapped: this.floorMapped(),
    };
  }

  /** The boons on offer while the party camps. */
  private campState(): CampState | undefined {
    if (!this.online) {
      const hero = this.localHero;
      const { campTicks } = this.world;
      if (!hero || campTicks === 0) return undefined;
      const story = campLine(this.room().level ?? 0);
      const gift = giftLine(this.world.giftGold);
      const seconds = this.world.patient ? undefined : Math.ceil(campTicks / TICK_RATE);
      return { ...hero, story, gift, seconds };
    }
    const net = this.net;
    if (!net?.self || net.status !== "playing" || !net.floor?.camp) return undefined;
    const seconds = Math.max(Math.ceil((net.floor.camp - net.timerTick()) / TICK_RATE), 0);
    const shopped = (net.floor.shop.shopped & (1 << (net.slot ?? 0))) !== 0;
    const gift = giftLine(net.floor.quest.gift);
    const story = this.mercy.restarted || campLine(net.floor.level);
    return { ...net.self, shopped, story, gift, seconds };
  }

  /** The introduction of a boss that everybody is being shown. */
  private introState(): IntroState | undefined {
    const { net, online } = this;
    const boss = loneBoss(this.room().arena);
    if (boss === undefined || (online && net?.status !== "playing")) return undefined;
    const ends = online ? (net?.floor?.intro ?? 0) : this.world.tick + this.world.introTicks;
    const now = online ? net!.timerTick() : this.world.tick;
    if (ends === 0 || (!online && ends === now)) return undefined;
    return { boss, left: (ends - now) / TICK_RATE, paused: net?.phase === "paused" };
  }

  private questState(): QuestState {
    return this.online ? (this.net?.floor?.quest ?? NO_QUESTS) : questState(this.world);
  }

  /** Offline there is no roster: the bots say themselves that they do not count. */
  private counts(slot: number): boolean {
    return this.online ? (this.net?.counts(slot) ?? true) : !this.world.heroes[slot]?.away;
  }

  /** What this player knows of the quests; undefined before there is a floor. */
  private questSight(heroes: readonly HeroView[]): QuestSight | undefined {
    const known = !this.online || (this.net?.status === "playing" && !!this.net.floor);
    if (!known || this.stress) return undefined;
    const able = heroes.filter((h) => h.health > 0 && this.counts(h.slot));
    return {
      room: this.room(),
      quest: this.questState(),
      beaten: (this.online ? this.net?.secrets?.beaten : this.world.bossesBeaten) ?? 0,
      own: watching ? undefined : heroes.find((h) => h.slot === this.ownSlot()),
      able: able.map((h) => h.slot),
      places: able,
    };
  }

  /** A click on a quest's line: off to where something can be done for it. */
  private followQuest(quest: number): void {
    const sight = this.questSight(this.heroViews());
    // On a phone the quests stand beside the open menu too.
    if (TOUCH) this.help.toggle(false);
    if (!sight?.own || !this.ownHealth() || this.covered || this.over()) return;
    const hinted = this.questsTold();
    const explored = this.online ? (this.net?.explored ?? NOTHING) : this.world.explored;
    // Until the map shows the quests' places, only to those the party has been to.
    const ask = (): Point | string =>
      nextStep(sight, quest, ({ x, y }) => hinted || explored.has(exploreCell(sight.room, x, y)));
    const next = ask();
    if (typeof next === "string") {
      this.quests.say(() => {
        // Asked again for the language of the moment.
        const now = ask();
        return typeof now === "string" ? now : next;
      });
    } else this.mouse.walkTo(next);
  }

  /** Ticks left of the own Stealth. */
  private ownStealth(): number {
    if (!this.online) return this.localHero?.stealthTicks ?? 0;
    return this.net?.own?.stealthTicks ?? 0;
  }

  /** Whose surprise this floor has: the server says, local play goes by this computer's date. */
  private holiday(): Holiday | "" {
    // The same picture on every day of the year.
    if (measuring) return "";
    if (this.online) return this.net?.floor?.holiday ?? "";
    return holidayOn(this.day, this.room().level ?? 0) ?? "";
  }

  /** A new floor (other walls) means new scenery and no old destination. */
  private layOut(): void {
    const room = this.room();
    if (room.walls === this.laid) return;
    this.laid = room.walls;
    // Every floor of a run has the run's seed plus its level.
    const level = room.level ?? 1;
    const run = (room.seed ?? 0) - level;
    this.deepest = run === this.run ? Math.max(this.deepest, level) : level;
    this.run = run;
    this.scenery.build(
      room,
      this.heroViews().map(({ heroClass }) => heroClass),
    );
    this.mouse.stop();
    this.numbers.clear();
  }

  private doorTargets(): DoorTarget[] {
    const room = this.room();
    const doors = room.doors.map((door, index): DoorTarget => {
      const open = !room.solid[door.cells[0]!];
      return { index, x: door.x, y: door.y, open, leaf: doorLeaf(room, door, open) };
    });
    // A staircase is clicked like a door: walk there and use it. A standing shrine too.
    const shrines = this.freeShrines();
    const up = this.isTop(room) ? undefined : wayUp(room);
    const stairs = [up, room.exit, ...shrines].flatMap((at) =>
      at && room.level !== undefined
        ? [
            {
              index: -1,
              x: at.x,
              y: at.y,
              open: true,
              leaf: { hinge: { x: at.x - 20, y: at.y }, end: { x: at.x + 20, y: at.y } },
              // A run on a phone begins beside them, and nobody means to go back at once.
              margin: TOUCH && at === up ? 15 : 30,
              ...(shrines.includes(at) ? { reach: SHRINE_RADIUS } : {}),
            },
          ]
        : [],
    );
    const keeper = this.keeperPlace();
    const folk = [...folkTargets(room), ...(keeper ? [folkTarget(keeper)] : [])];
    // A ghost has no use for anything but a chat.
    if (this.net?.isHost) return folk;
    // Unseen one walks through doors and leaves them as they are.
    return this.ownStealth() > 0 ? stairs : [...doors, ...stairs, ...folk];
  }

  /** On a phone the class is chosen before the game: there is nothing to do on the surface. */
  private readonly isTop = (room: Room): boolean => TOUCH && room.level === 1;

  private freeShrines(): Point[] {
    const room = this.room();
    const count = this.online ? (this.net?.shrines?.count ?? 0) : this.world.shrineCount;
    const used = this.online
      ? (this.net?.shrines?.used ?? 0)
      : (this.world.shrineUsed[room.level ?? 0] ?? 0);
    return (room.shrines ?? []).slice(0, count).filter((_, i) => !(used & (1 << i)));
  }

  /** What has changed on the floor: from the world, or from what the server told. */
  private lootState(): LootState & { gold: number } {
    if (!this.online) {
      const { broken, traps, drops, gold } = this.world;
      return {
        broken: new Set(broken.flatMap((b, i) => (b ? [i] : []))),
        traps: new Map(traps.map((t, i) => [i, t.phase])),
        drops: drops.filter((d) => d.owner === undefined || d.owner === this.ownSlot()),
        gold,
      };
    }
    const floor = this.net?.floor;
    return {
      broken: new Set(floor?.broken),
      traps: new Map(floor?.traps),
      drops: (floor?.drops ?? [])
        .filter(([, , , owner]) => owner === -1 || owner === this.net?.slot)
        .map(([x, y, kind, , , rarity]) => ({ x, y, kind, rarity: Math.max(rarity, 0) })),
      gold: floor?.gold ?? 0,
    };
  }

  private ownGear(): readonly number[] {
    return (this.online ? this.net?.self?.gear : this.localHero?.gear) ?? [0, 0, 0];
  }

  /** Something better was found: what it gives, for a few seconds. */
  private showGear(gear: readonly number[]): void {
    // What one starts with further down is no find.
    // Nor is what an earlier run had, when the lead takes it up again.
    const room = this.room();
    const whose = `${this.ownSlot()}:${(room.seed ?? 0) - (room.level ?? 0)}`;
    const other = this.gearOf !== whose;
    this.gearOf = whose;
    const now = [...gear];
    if (!other && this.gearBefore && gearCard(this.gearBefore, now)) {
      this.gearFound = { before: this.gearBefore, now };
      this.gearUntil = this.time.now + GEAR_NOTE_MS;
    }
    this.gearBefore = now;
    const found = this.time.now < this.gearUntil ? this.gearFound : undefined;
    // Asked for in every frame, as the language may change.
    const card = found && gearCard(found.before, found.now);
    this.gearNote.setVisible(card !== undefined);
    if (!card) return;
    this.gearNote.setText(card.text).setColor(cssColor(RARITY_COLORS[card.rarity]!));
    // Above the cards of the practice and of burrs and the like, if they are there.
    const { y, height } = page.frame;
    const top = Math.min(
      ...[this.onboarding.cardTop, this.plightCard.top, this.quests.boxTop].map(
        (edge) => edge ?? Infinity,
      ),
    );
    const covered = (top - y) * (SCREEN_HEIGHT / height);
    const lowest = covered - this.gearNote.height / 2 - 8;
    this.gearNote.setY(Math.min(SCREEN_HEIGHT - this.gearNoteUp, lowest));
  }

  private listenForMouse(): void {
    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      this.net?.back();
      const { ground, body } = this.pointed(pointer);
      const friends = this.friends();
      this.standFrom(pointer);
      // On a Mac a Ctrl click may arrive as the right button: it is meant as the left.
      const { ctrlKey } = pointer.event as MouseEvent;
      if (pointer.button === 2 && !ctrlKey) this.mouse.rightPress(ground, body, friends);
      else {
        // A click at one's own feet is a walk, not a wish to be healed.
        const others = friends.filter((f) => f.id !== this.ownSlot());
        const doors = this.doorTargets();
        this.mouse.leftPress(ground, this.targets(), body, doors, this.ownPlace(), others);
      }
    });
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => {
      const { ground, body } = this.pointed(pointer);
      this.standFrom(pointer);
      this.mouse.move(ground, body);
    });
    const release = (pointer: Phaser.Input.Pointer): void => {
      if (!pointer.leftButtonDown()) this.mouse.leftRelease();
    };
    this.input.on("pointerup", release);
    this.input.on("pointerupoutside", release);
    watchPresence(window, () => this.mouse.present());
    // Pressed or let go with the pointer at rest.
    const key = (event: KeyboardEvent): void => {
      this.mouse.stand = event.ctrlKey || event.metaKey;
    };
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", () => (this.mouse.stand = false));
  }

  private standFrom(pointer: Phaser.Input.Pointer): void {
    const { ctrlKey, metaKey } = pointer.event as MouseEvent;
    this.mouse.stand = ctrlKey || metaKey;
  }

  /** A finger has tapped the room, at this place of the page: only things and hurt friends count. */
  private tapRoom({ x, y }: Point): void {
    const { canvas } = this.game;
    const box = canvas.getBoundingClientRect();
    const { ground, body } = this.pointed({
      x: ((x - box.x) * canvas.width) / box.width,
      y: ((y - box.y) * canvas.height) / box.height,
    });
    const others = this.friends().filter((f) => f.id !== this.ownSlot());
    this.mouse.tap(ground, body, this.doorTargets(), this.ownPlace(), others);
  }

  /** Only within reach: otherwise the Mend would go to somebody else. */
  private mendRow(friend: Friend | undefined): void {
    const own = this.ownPlace();
    if (!friend?.hurt || !own) return;
    const [mend] = CLASSES[HeroClass.Cleric].skills;
    if (Math.hypot(friend.x - own.x, friend.y - own.y) <= mend.range) this.mouse.mend(friend);
  }

  /** The world position under the pointer: on the floor, and at chest height. */
  private pointed(pointer: Point): {
    ground: { x: number; y: number };
    body: { x: number; y: number };
  } {
    const at = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    return { ground: toWorld(at.x, at.y), body: toWorld(at.x, at.y + 24) };
  }

  /** What the thumbs mean, on top of the keys. */
  private thumbInput(keys: HeroInput, hero: Point, room: Room, confused: boolean): HeroInput {
    if (!this.hands) return keys;
    const targets = this.targets();
    const { buttons, ...hand } = this.hands.thumbs.sample({
      hero,
      heroClass: this.ownClass() ?? HeroClass.Warrior,
      fiends: targets.filter((t) => t.id >= 0),
      things: targets.filter((t) => t.id < 0),
      seen: (at) => lineOfSight(room, hero, at),
      turned: confused,
      ...(this.localHero ? { looks: { x: this.localHero.aimX, y: this.localHero.aimY } } : {}),
    });
    const walks = hand.stickX !== 0 || hand.stickY !== 0;
    const { stickX, stickY } = walks ? hand : keys;
    return { ...keys, ...hand, stickX, stickY, buttons: keys.buttons | buttons };
  }

  /** What the button with words would do where the own hero stands. */
  private usable(own: HeroView, heroes: readonly HeroView[]): UseKind | undefined {
    const room = this.room();
    // On the way out already.
    if (own.ready || this.cleared() || this.departState().depart > 0) return undefined;
    const middle = (cell: number): Point => ({
      x: ((cell % room.columns) + 0.5) * room.tile,
      y: (Math.floor(cell / room.columns) + 0.5) * room.tile,
    });
    return useNear(own, {
      down: this.exitOpen() ? room.exit : undefined,
      up: this.isTop(room) ? undefined : wayUp(room),
      shrines: this.freeShrines(),
      map: this.floorkeeper.useful,
      people: folkTargets(room).map(({ x, y, reach = 0 }) => ({ x, y, reach })),
      // Unseen one leaves doors as they are.
      doors: own.hidden
        ? []
        : room.doors.map(({ x, y, cells }) => ({
            ...{ x, y, open: !room.solid[cells[0]!] },
            cells: cells.map(middle),
          })),
      bodies: [
        ...heroes.map(({ x, y }) => ({ x, y, radius: HERO_RADIUS })),
        ...this.enemyTargets(),
      ],
    });
  }

  /** The controls of a phone, and what they are about to do. */
  private drawHands(views: readonly HeroView[], own: HeroView | undefined, time: number): void {
    const { hands, aim } = this;
    if (!hands || !aim) return;
    const plays = !!own && own.health > 0 && !this.covered && !this.over() && !upright();
    const faces = views
      .filter((hero) => hero !== own)
      .sort((a, b) => a.slot - b.slot)
      .map((hero): Face => {
        const plight = plightOf(hero, this.bell);
        return faceOf(hero, own, {
          treatable: treatable(hero),
          ...(plight ? { plight: PLIGHT_WORDS[plight] } : {}),
        });
      });
    hands.draw({
      heroClass: plays ? own.heroClass : undefined,
      faces,
      use: plays ? this.usable(own, views) : undefined,
      potion:
        plays && (own.health < own.most || treatable(own) || (this.ownState()?.ready[5] ?? 0) > 0),
    });
    const { aiming, thumbs } = hands;
    const target =
      thumbs.target === undefined ? undefined : this.targets().find((t) => t.id === thumbs.target);
    aim.draw(
      own && plays
        ? {
            ...{ hero: own, heroClass: own.heroClass, aiming, target },
            friend: views.find((hero) => hero.slot === aiming?.friend),
            down: views.filter((hero) => hero !== own && hero.health === 0),
          }
        : undefined,
      time / 1000,
    );
  }

  private enemyTargets(): Target[] {
    return (
      this.enemyViews()
        .enemies.filter((e) => e.state !== EnemyState.Dying && e.state !== EnemyState.Asleep)
        // Behind his shield there is no point in shooting at the King.
        .filter((e) => e.type !== EnemyType.King || e.state === EnemyState.Dazed)
        .map((e) => ({
          id: e.id,
          x: e.x,
          y: e.y,
          radius: (ENEMY_KINDS[e.type as FiendType] ?? BOSSES[e.type])?.radius ?? 12,
        }))
    );
  }

  /** Enemies, and barrels and crates still whole: negative ids. */
  private targets(): Target[] {
    if (this.net?.isHost) return [];
    const { broken } = this.lootState();
    const whole = this.room().containers.flatMap((c, i) =>
      broken.has(i) ? [] : [{ id: -1 - i, x: c.x, y: c.y, radius: CONTAINER_RADIUS }],
    );
    return [...this.enemyTargets(), ...whole];
  }

  /** Everybody standing, for skills that help somebody. */
  private friends(): Friend[] {
    return this.heroViews()
      .filter((h) => h.health > 0)
      .map((h) => ({
        id: h.slot,
        x: h.x,
        y: h.y,
        radius: HERO_RADIUS,
        // A Mend takes burrs off, too, but does not help the confused.
        hurt: h.health < h.most || treatable(h),
      }));
  }

  /** What the shrines' view needs, from the world or from what the server told. */
  private shrineSight(
    views: readonly HeroView[],
    ownSlot: number | undefined,
    time: number,
  ): ShrineSight | undefined {
    const room = this.room();
    const level = room.level ?? 0;
    const state = this.online
      ? this.net?.shrines
      : { count: this.world.shrineCount, used: this.world.shrineUsed[level] ?? 0 };
    // Also where there are no shrines: a boon goes with its hero.
    if (!state) return undefined;
    const local = this.localHero;
    const boon = this.online
      ? (this.net?.boon ?? { type: 0, ticks: 0 })
      : { type: local?.shrine ?? 0, ticks: local?.shrineTicks ?? 0 };
    const own = views.find((view) => view.slot === ownSlot);
    /** The own one is known to the tick, and in local play everybody's. */
    const auraOf = (slot: number): { type: number; ebb: number } => {
      if (this.online) {
        const { type, ebb } = this.net?.auraOf(slot) ?? { type: 0, ebb: 0 };
        if (slot === ownSlot && type === boon.type) return { type, ebb: ebbLeft(boon.ticks) };
        return { type, ebb: this.ebbs.left(slot, type, ebb, time / 1000) };
      }
      const hero = this.world.heroes[slot];
      const type = hero && hero.health > 0 ? hero.shrine : 0;
      return { type, ebb: type ? ebbLeft(hero!.shrineTicks) : 0 };
    };
    const open = this.exitOpen() || this.cleared();
    return {
      room,
      ...state,
      own: own && {
        x: own.x,
        y: own.y,
        heroClass: own.heroClass,
        shrine: boon.type,
        ticks: boon.ticks,
      },
      auras: views.map((view) => ({
        x: view.x,
        y: view.y,
        slot: view.slot,
        own: view.slot === ownSlot,
        lift: stepHeight(room, open, view),
        ...auraOf(view.slot),
      })),
    };
  }

  /** Shrines the party has seen, in their colours, on the map. */
  private shrineMarks(
    sight: ShrineSight | undefined,
    explored: ReadonlySet<number>,
  ): { x: number; y: number; color: number }[] {
    if (!sight) return [];
    return (sight.room.shrines ?? []).slice(0, sight.count).flatMap((shrine, i) => {
      const color = SHRINE_COLORS[shrine.type];
      const seen = this.floorMapped() || explored.has(exploreCell(sight.room, shrine.x, shrine.y));
      return seen && !(sight.used & (1 << i)) && color ? [{ x: shrine.x, y: shrine.y, color }] : [];
    });
  }

  private ownSlot(): number | undefined {
    return this.online ? this.net?.slot : (watching?.slot ?? 0);
  }

  private ownPlace(): Point | undefined {
    return this.online ? this.net?.view() : this.localHero;
  }

  /** Keys as the player means them on screen, turned into world directions, plus the mouse. */
  private ownInput(hero: { x: number; y: number } | undefined): HeroInput {
    const keys = inputToWorld(sampleInput(this.keys.sample()));
    if (!hero) return keys;
    // A hero who is down forgets where they were going.
    if (this.ownHealth() === 0) this.mouse.stop();
    const pointer = this.input.activePointer;
    if (pointer.moveTime || pointer.downTime) {
      const { ground, body } = this.pointed(pointer);
      this.mouse.track(ground, body);
    }
    this.mouse.as(this.ownClass() ?? HeroClass.Warrior, this.ownStealth() > 0);
    const room = this.room();
    // Doors do not stop a ghost.
    const ways = this.net?.isHost ? { ...room, solid: room.walls as boolean[] } : room;
    const friends = this.net?.isHost ? [] : this.friends();
    const local = this.localHero;
    const confused = this.online ? !!this.net?.turned : !!local && turned(local);
    const meant = this.thumbInput(keys, hero, room, confused);
    const input = this.mouse.input(meant, hero, this.targets(), ways, friends, confused);
    if (!this.covered) {
      const uses = (input.buttons & Button.Use) !== 0;
      this.talk.press(uses, room, hero, this.time.now);
      this.floorkeeper.press(uses);
    }
    this.practise(input, hero);
    return this.isTop(room) ? notUp(input, room, hero) : input;
  }

  /** The card of the guided first minute can be seen. The box of a quest takes its place. */
  private get cardVisible(): boolean {
    const joined = !this.online || (this.net?.status === "playing" && !!this.net.floor);
    return (
      joined &&
      !this.net?.isHost &&
      (this.ownHealth() ?? 0) > 0 &&
      !this.covered &&
      !this.over() &&
      this.quests.boxTop === undefined &&
      // Between two thumbs there is room for one of them.
      !(TOUCH && this.plightCard.top !== undefined) &&
      !this.reading
    );
  }

  /** What is read where a run begins is there: the intro, the two pages for a team, or what to do. */
  private get reading(): boolean {
    return this.prologue.open || this.briefing.open || this.welcome.open;
  }

  /** Something lies over the middle of the game. */
  private get covered(): boolean {
    return this.hides || (TOUCH && this.reading);
  }

  /** The same but for what is read where a run begins, which waits for it too. */
  private get hides(): boolean {
    const beside = page.cramped && (this.chat.open || this.guide.open);
    const waiting = this.campState() !== undefined || this.introState() !== undefined;
    return this.help.open || beside || waiting || (SOLO_APP && gate.shut);
  }

  /** What the own input means for the guided first minute. */
  private practise({ buttons }: HeroInput, at: Point): void {
    const { level, exit } = this.room();
    // Nobody acts in a pause or a camp, whatever is pressed.
    const waiting = this.campState() !== undefined || this.introState() !== undefined;
    const still = this.net?.phase === "paused" || waiting || this.departState().load > 0;
    const heroClass = this.ownClass();
    if (still || level === undefined || heroClass === undefined || !this.ownHealth()) return;
    this.onboarding.tick(
      { buttons, at, heroClass, level, stairs: exit, visible: this.cardVisible },
      {
        revive: () => this.fallenNear,
        potion: () => {
          const own = this.ownState();
          return !!own && own.potions > 0 && this.ownHealth()! * 2 < own.most;
        },
      },
    );
  }

  /** The card, the caption, and the arrow to where the card leads. */
  private drawOnboarding(time: number): void {
    if (this.stress) return;
    const room = this.room();
    const { level, seed } = room;
    const known = !this.online || (this.net?.status === "playing" && !!this.net.floor);
    // Where a run on a phone begins there is no yard; a ghost has nothing to do down there.
    const begins = level === 0 || (TOUCH && level === this.firstLevel);
    const plays = known && !this.net?.isHost;
    const lobby = this.online && this.net?.phase === "lobby";
    const run = level !== undefined && seed !== undefined ? seed - level : undefined;
    const covered = this.hides || this.over() || upright();
    const prologue = this.prologue.frame(
      plays && !watching && run !== undefined
        ? { run, level: level!, lobby, begins, covered, calm: isCalm(), waits: TOUCH }
        : undefined,
      this.game.loop.rawDelta,
    );
    this.prologueView.show(prologue);
    const page = this.briefing.frame(
      plays && !watching && !TOUCH && run !== undefined
        ? {
            ...{ run, level: level!, lobby },
            // Alone there is nobody to write to, to call or to go with.
            due: this.online && begins && this.prologue.past,
            covered: covered || this.prologue.open,
            // To the others, or they still choose their class.
            busy: isTyping(document.activeElement) || this.heroPanel.inUse,
          }
        : undefined,
    );
    this.briefingView.show(page, !!this.voice?.available, this.notice());
    const before = this.prologue.open || this.briefing.open;
    const first = this.welcome.frame(plays ? level : undefined, begins, before);
    this.welcomeView.show(first && !before && !this.help.open && !this.over());
    const own = this.ownPlace();
    const state =
      known && level !== undefined && run !== undefined
        ? {
            run,
            level,
            lobby,
            told: this.prologue.told,
            covered: this.covered || this.over() || this.reading,
            atKeeper: this.floorkeeper.talking,
            // Only a boss has something to say.
            enemies: room.arena ? this.enemyViews().enemies : [],
            exitOpen: this.exitOpen(),
            favoured: favoured(this.questState(), level),
            news: this.quests.talking,
            attacked: () => !!own && underAttack(own, this.enemyViews().enemies),
          }
        : undefined;
    this.onboarding.draw(this.cardVisible, state, this.game.loop.rawDelta);

    const whole = (): Point[] => {
      const { broken } = this.lootState();
      return room.containers.filter((_, i) => !broken.has(i));
    };
    const target = own && this.onboarding.target(whole, room.exit, own);
    this.pointer.setVisible(!!target);
    if (!own || !target) return;
    const at = pointer(toScreen(own.x, own.y), toScreen(target.x, target.y));
    const swing = Math.sin(time / 180) * 5;
    this.pointer
      .setPosition(at.x + Math.cos(at.angle) * swing, at.y + Math.sin(at.angle) * swing)
      .setRotation(at.angle);
  }

  private collectInputs(): Map<number, HeroInput> {
    if (measuring) return measuredInputs(this.world);
    const inputs = new Map<number, HeroInput>();
    inputs.set(0, this.ownInput(this.world.heroes[0]));
    if (!this.stress) {
      for (const [slot, input] of botInputs(this.world, this.botSlots, this.ways)) {
        inputs.set(slot, input);
      }
      return inputs;
    }
    // In the stress test they only circle.
    const t = this.world.tick / 60;
    for (const slot of this.botSlots) {
      const bot = this.world.heroes[slot];
      if (bot) bot.away = true;
      const [stickX, stickY] = [Math.cos(t + slot), Math.sin(t * 0.7 + slot * 2)];
      inputs.set(slot, { stickX, stickY, buttons: 0 });
    }
    return inputs;
  }

  private heroViews(): HeroView[] {
    if (!this.online) {
      return this.world.heroes
        .filter((hero) => hero !== undefined)
        .map((hero) => ({
          ...hero,
          hidden: hero.stealthTicks > 0,
          slowed: hero.slowTicks > 0,
          looks: looksOf(hero),
          most: maxHealth(hero),
          action: hero.dodgeTicks > 0 ? Action.Dodge : hero.action,
          revive: hero.reviveTicks / REVIVE_TICKS,
          aid: aidOf(hero),
        }));
    }
    const net = this.net;
    if (!net) return [];
    const views: HeroView[] = net
      .others()
      .filter((e) => e.kind === EntityKind.Hero)
      .map((e) => ({
        slot: e.id,
        heroClass: classOf(e.variant),
        hidden: e.hidden ?? false,
        looks: e.looks ?? [0, 0],
        x: e.x,
        y: e.y,
        aimX: Math.cos(e.aim),
        aimY: Math.sin(e.aim),
        action: e.action,
        health: e.health,
        most: net.mostHealth(e.id) ?? maxHealth({ heroClass: classOf(e.variant) }),
        ready: e.ready,
        ailment: e.ailment ?? 0,
        helped: e.helped ?? false,
        slowed: e.slowed ?? false,
        revive: e.health === 0 ? reviveProgress(e.aim) : 0,
        aid: net.aidOf(e.id),
      }));
    const own = net.view();
    if (own && net.slot !== undefined && !net.isHost) {
      const revive = net.health === 0 ? reviveProgress(net.serverAim ?? 0) : 0;
      views.push({
        slot: net.slot,
        heroClass: net.heroClass,
        hidden: net.hidden,
        looks: net.looks,
        action: net.action,
        health: net.health,
        most: net.mostHealth(net.slot) ?? maxHealth(net),
        ready: net.ready,
        ailment: net.ailment,
        helped: net.helped,
        slowed: net.slowed,
        aid: net.aidOf(net.slot),
        revive,
        ...own,
      });
    }
    return views;
  }

  /** Where the host's ghost is, if there is one. */
  private ghostPlace(): Point | undefined {
    const { net } = this;
    if (!net) return undefined;
    return net.isHost ? net.view() : net.others().find((e) => e.kind === EntityKind.Ghost);
  }

  private enemyViews(): { enemies: EnemyView[]; shots: ShotView[] } {
    if (!this.online) {
      return {
        enemies: this.world.enemies.map((e) => ({
          id: e.id,
          type: e.type,
          elite: e.elite,
          nth: e.nth,
          x: e.x,
          y: e.y,
          facing: Math.atan2(e.facingY, e.facingX),
          health: e.health / e.maxHealth,
          state: e.state,
          burning: e.burnTicks > 0,
          marked: e.markTicks > 0,
        })),
        shots: this.world.shots.map((shot) => ({
          ...shot,
          kind: shotKind(shot),
          slot: shot.targetSlot,
        })),
      };
    }
    const others = this.net?.others() ?? [];
    return {
      enemies: others
        .filter((e) => e.kind === EntityKind.Enemy)
        .map((e) => ({
          id: e.id,
          type: e.variant ?? 0,
          elite: e.elite ?? false,
          nth: e.nth ?? 0,
          x: e.x,
          y: e.y,
          facing: e.facing,
          health: e.health / 255,
          state: e.action,
          burning: e.burning ?? false,
          marked: e.marked ?? false,
        })),
      shots: others
        .filter((e) => e.kind === EntityKind.Projectile && isShot(e.action))
        .map((e) => ({
          id: e.id,
          x: e.x,
          y: e.y,
          fuse: e.health,
          kind: e.action,
          ...(e.action === Marked.Bell ? { slot: facingAsSlot(e.facing) } : {}),
          ...(e.radius ? { radius: e.radius } : {}),
        })),
    };
  }

  /** What flies for the effects; where several bosses fight, with the one who threw it. */
  private thrownBy(shots: readonly ShotView[], enemies: readonly EnemyView[]): EffectShot[] {
    // A shake and the bell are thrown by nobody.
    const thrown = shots.filter((s) => s.kind !== Marked.Burrs && s.kind !== Marked.Bell);
    const { arena } = this.room();
    if (!arena || arena.bosses.length < 2) return thrown;
    const by = this.throwers.of(thrown, enemies);
    return thrown.map((shot) => ({ ...shot, by: by.get(shot.id) }));
  }

  /** What the heroes have shot and laid, spores of the fiends excepted. */
  private missileViews(): MissileView[] {
    if (!this.online) {
      const { bolts, zones } = this.world;
      return [
        ...zones.map((z) => ({ ...z, angle: 0, left: z.ticks / z.total })),
        ...bolts.map((b) => ({
          ...b,
          angle: Math.atan2(b.dy, b.dx),
          radius: 0,
          left: 1,
          look: weaponLook(this.world, b),
        })),
      ];
    }
    return (this.net?.others() ?? [])
      .filter((e) => e.kind === EntityKind.Projectile && !isShot(e.action))
      .map(({ id, x, y, action, facing, health, radius }) => ({
        id,
        x,
        y,
        kind: action,
        angle: facing,
        radius: radius ?? 0,
        left: health / 255,
        ...([Missile.Light, Missile.Arrow, Missile.Orb].some((m) => m === action)
          ? { look: health }
          : {}),
      }));
  }

  /** Where the camera looks while bots play. */
  private watched(heroes: readonly HeroView[]): Point | undefined {
    const awake = (state: number): boolean =>
      state !== EnemyState.Asleep && state !== EnemyState.Dying;
    const boss = this.world.enemies.find((e) => isBoss(e.type) && awake(e.state));
    return watching?.look(heroes, boss, this.game.loop.delta / 1000);
  }

  private draw(time: number): void {
    this.rings.clear();
    this.showProfile();
    const views = this.heroViews();
    keepParty(
      this,
      views.map(({ heroClass }) => heroClass),
    );
    const ownSlot = this.ownSlot();
    const own = views.find((view) => view.slot === ownSlot);
    this.fallenNear = views.some((hero) => {
      if (!own || hero === own || hero.health > 0) return false;
      const { x, y } = toScreen(hero.x - own.x, hero.y - own.y);
      return Math.abs(x) < SCREEN_WIDTH / 2 && Math.abs(y) < SCREEN_HEIGHT / 2;
    });
    const ghost = this.ghostPlace();
    /** Where this player is, also as the host. */
    const self = own ?? (this.net?.isHost ? ghost : undefined);
    const everybody = ghost ? [...views, { slot: HOST_SLOT, x: ghost.x, y: ghost.y }] : views;
    const middle = this.watched(views) ?? self ?? this.room().spawn;
    const focus = toScreen(middle.x, middle.y);
    this.sharpness.centerOn(focus.x, focus.y);
    this.layOut();
    this.scenery.view(middle, time);
    const scurrying = this.scenery.live(middle, views, time);
    for (const at of self ? scurrying : []) {
      const away = Math.hypot(at.x - self!.x, at.y - self!.y);
      if (away < HEARING_RANGE) this.audio.play("scurry", 1 - away / HEARING_RANGE);
    }
    const greeted = this.scenery.celebrate(this.holiday(), middle, views, time);
    if (self && greeted) {
      const away = Math.hypot(greeted.x - self.x, greeted.y - self.y);
      if (away < HEARING_RANGE) this.audio.play("surprise", 1 - away / HEARING_RANGE);
    }
    this.loot.view(this.room(), this.lootState(), time);

    for (let slot = 0; slot < MAX_PLAYERS; slot++) {
      this.bodies[slot]?.setVisible(false);
      this.cloths[slot]?.setVisible(false);
      this.gear.hide(slot);
      this.aims[slot]?.clear();
    }
    for (const name of this.names) name.setVisible(false);
    this.drawGhost(ghost, time);
    // Further down the screen is nearer to the viewer, so it is drawn later.
    const { enemies, shots } = this.enemyViews();
    for (const e of enemies) {
      const near = !!self && Math.hypot(e.x - self.x, e.y - self.y) <= PACK_TRIGGER_RANGE;
      if (e.elite && near) e.name = eliteName(this.room(), e.nth);
      e.carries = carries(e.type, e.elite, this.room().level);
    }
    this.bell = this.over() ? undefined : bellSight(shots, views, this.room().arena);
    this.helpProgress.update(views, Math.min(this.game.loop.rawDelta, 250));
    this.plights.begin();
    this.scenery.update(
      time,
      self,
      enemies.filter((e) => (e.elite || isBoss(e.type)) && e.state !== EnemyState.Dying),
      !!own &&
        own.health > 0 &&
        (this.online ? this.net?.boon.type : this.localHero?.shrine) === Shrine.Lantern,
      own?.ailment === Ailment.Snuffed,
    );
    const { gold, traps, broken } = this.lootState();
    const gear = this.ownGear();
    this.showGear(gear);
    // The effects know the fiends of the Crypt only: the others borrow their shapes.
    const voices = enemies.map((e) => ({
      ...e,
      type: voiceOf(e.type),
      ...(isBoss(e.type) ? { boss: e.type } : {}),
    }));
    const missiles = this.missileViews();
    const room = this.room();
    this.audio.floor(this.room().level);
    this.audio.frame({
      floor: this.room().walls,
      ownSlot,
      heroes: views,
      enemies,
      doors: room.doors.map(({ x, y, cells }) => ({ x, y, open: !room.solid[cells[0]!] })),
      containers: room.containers.map(({ x, y }, i) => ({ x, y, broken: broken.has(i) })),
      gold,
      gear: gear.reduce((sum, rarity) => sum + rarity, 0),
      exitOpen: this.exitOpen(),
      cleared: this.cleared(),
      over: this.over(),
      bell: this.bell,
      moons: missiles.filter((m) => m.kind === Missile.Pillar),
      bursts: burstsAmong(room.level, shots),
    });
    const blows = this.effects.frame(
      {
        floor: this.room().walls,
        ownSlot,
        heroes: views,
        enemies: voices,
        shots: this.thrownBy(shots, enemies),
        bell: this.bell,
        over: this.over(),
        bossesHere: this.room().arena?.bosses,
        place: effectPlace(this.room().level),
        missiles,
        traps: room.traps.map(({ x, y }, i) => ({ x, y, phase: traps.get(i) ?? TrapPhase.Armed })),
        containers: room.containers,
        broken,
        solid: stopsFlight(room),
      },
      this.online ? (this.net?.timerTick() ?? 0) : this.world.tick,
      time,
      this.scenery.lit ? 1 : 0.5,
    );
    // One blow is too small a share of a boss's health to show in a snapshot, so its hit sound
    // comes with the picture of the blow.
    for (const at of self ? blows : []) {
      const away = Math.hypot(at.x - self!.x, at.y - self!.y);
      if (away < HEARING_RANGE) this.audio.play("hit", 1 - away / HEARING_RANGE, at.boss);
    }
    this.missiles.draw(missiles, time);
    this.aids.draw(
      views.map((view) => ({ ...view, own: view.slot === ownSlot })),
      time,
    );
    const played = this.online ? this.net?.hall : hallState(this.world);
    const hall = this.over() ? undefined : played;
    const king = enemies.find((e) => e.type === EnemyType.King && e.state !== EnemyState.Dying);
    this.hall.draw(this.room(), hall, views, king, time);
    const now = this.online ? (this.net?.timerTick() ?? 0) : this.world.tick;
    const arena = this.room().arena;
    // On the way in already: the boss wakes as soon as most of the party is inside.
    const near = arena ? arena.half + BOSS_NOTICE : 0;
    const before =
      !!self && !!arena && Math.abs(self.x - arena.x) <= near && Math.abs(self.y - arena.y) <= near;
    const begins = this.fight.begins(enemies, now);
    if (arena && arena.bosses.length > 1) {
      const stands = !!this.bell || !views.some((hero) => hero.health > 0 && inArena(arena, hero));
      const next = this.turns.next(enemies, arena.bosses, now, stands);
      this.boss.several(
        this.over() ? undefined : hallPanel(enemies, arena.bosses, hall, now, next),
      );
    } else {
      this.boss.show(
        this.over()
          ? undefined
          : bossPanel(enemies, hall, now, this.secretsThatCount(), before, begins),
      );
    }
    this.help.refresh();
    this.party.draw(
      partyLines(
        views.map((hero) => ({ ...hero, plight: plightOf(hero, this.bell) })),
        this.net?.roster ?? [],
        ownSlot,
        (slot) => this.nameOf(slot),
        this.voice?.speaking,
        (slot, signal) => this.net?.calls.has(slot, signal) ?? false,
      ),
      this.ownClass() === HeroClass.Cleric,
    );
    this.drawStealth(own);
    // With four bosses at once they are shown whatever is set.
    this.enemies.setMarks(this.marks || this.room().level === CASTING_HALL);
    const drawables = [
      ...this.enemies.draw(
        enemies,
        shots,
        this.online ? (this.net?.timerTick() ?? 0) : this.world.tick,
        this.bell,
      ),
      ...views.map((hero) => ({
        key: hero.x + hero.y,
        paint: (depth: number) => {
          if (this.marks) this.drawAction(hero, hero.slot === ownSlot);
          if (hero.health === 0) this.drawRevive(hero, time);
          this.drawHero(hero, depth, time);
        },
      })),
    ];
    // Depth is the distance down the screen, so figures sort against the walls too.
    drawables.sort((a, b) => a.key - b.key);
    for (const [order, drawable] of drawables.entries())
      drawable.paint(drawable.key + order / 1000);
    this.revives.done();
    this.drawPlights(views, own, time);
    this.spreadNameTags();
    this.drawSpeaking();
    const sight = this.over() ? undefined : this.questSight(views);
    this.quests.draw(
      sight && {
        sight,
        // Its lines wait until the page that says what to do is closed.
        covered: this.covered || this.reading,
        busy:
          this.plightCard.top !== undefined ||
          (!!sight.own && underAttack(sight.own, this.enemyViews().enemies)),
        ms: Math.min(this.game.loop.rawDelta, 250),
      },
    );
    if (sight) {
      this.names.forEach((name, slot) => {
        if (name.visible) this.quests.carried(sight, slot, name);
      });
    }
    // In the fight with the King nobody is going anywhere: no sign over it.
    const fighting = !!king && king.state !== EnemyState.Asleep;
    this.drawStairs(views, own, fighting, time);
    this.drawDestination();
    this.banner.setText(
      announcement({
        down: !watching && this.ownHealth() === 0,
        over: this.over(),
        cleared: this.cleared(),
        level: this.room().level,
        goingUp: this.online ? this.net?.goingUp : this.world.travel === -1,
        wind: this.ownWind(),
      }),
    );
    const camp = this.campState();
    this.camp.show(camp);
    this.departing.show(this.departState(), room.level);
    this.standIn.show(this.net?.status === "playing" && this.net.bot);
    this.standIn.warn(this.net?.idleFor());
    // Its film, if it has one, is fetched on its floor and dropped once the boss is beaten.
    const ahead = !this.exitOpen() && !this.over() && !watching ? loneBoss(room.arena) : undefined;
    const intros = import.meta.env.DEV ? ALL_INTROS : FILMED;
    this.intro.expect(ahead !== undefined && isIntroduced(ahead, intros) ? ahead : undefined);
    this.intro.show(this.introState());
    // Greeted once a run: in its first camp.
    this.barrow.show(this.shopView(), room.walls, camp !== undefined, room.level === 2);
    const ended = this.net?.status === "ended";
    const out = this.showTrouble();
    const summary =
      (this.over() || ended) && !out
        ? this.online
          ? this.net?.summary
          : this.localSummary()
        : undefined;
    const offer = summary && this.offerSight();
    const again = this.online ? undefined : this.below.returnTo(this.world);
    this.summary.show(
      summary,
      (slot) => this.nameOf(slot),
      ended
        ? troubleOf("ended")!.text
        : this.online
          ? whatNext(this.net?.summary ?? { won: false, floor: 0, bosses: 0 })
          : watching && this.world.result === RunResult.Won
            ? say("Press {again} to watch another run.")
            : TOUCH
              ? ""
              : again !== undefined
                ? say("Or press {again} for a new run.")
                : `A new run starts in ${Math.ceil((RESTART_TICKS - this.overTicks) / TICK_RATE)} s, or press ${keyMap.name("again")}.`,
      ended && !this.over(),
      // It is the end only once nothing more is asked, and not where the hall may be tried again.
      namesWebsite(summary?.won === true && !offer && (ended || !fellBelow(summary)), {
        ended,
        allowed: !this.online || this.net?.website === true,
        host: this.net?.isHost === true,
      }),
      { offer, again },
    );
    const explored = this.online ? (this.net?.explored ?? NOTHING) : this.world.explored;
    const calls = this.net?.calls.others(ownSlot) ?? [];
    const secrets = this.online ? this.net?.secrets : secretProgress(this.world);
    if (secrets) {
      const { level = 0, seed = 0 } = this.room();
      const boss = this.screams.next(seed - level, secrets.found, secrets.beaten, time);
      if (boss !== undefined) this.audio.play("scream", 1, boss);
    }
    this.secretView.draw(
      secrets && {
        room: this.room(),
        progress: secrets,
        broken: this.lootState().broken,
        own,
      },
      middle,
      time,
    );
    const chests = this.chests();
    this.chestView.draw(chests, room.level ?? 0, ownSlot, own, middle, this.covered || this.over());
    const shrines = this.shrineSight(views, ownSlot, time);
    this.shrineView.draw(shrines, middle, time);
    this.signalButtons.reflect((signal) => this.net?.calls.has(ownSlot!, signal) ?? false);
    const map: MapSight = (this.mapSight = {
      room: this.room(),
      explored,
      heroes: everybody,
      ownSlot,
      places: [
        ...plateMarks(this.room(), hall),
        ...(sight ? questMarks(sight, this.questsTold()) : []),
        ...secretMarks(this.room(), secrets?.found ?? 0),
        ...this.shrineMarks(shrines, explored),
        ...chestMarks(chests, ownSlot),
        ...(this.floorMapped() ? lootMarks(this.dropsLeft()) : []),
      ],
      wayDown: this.online ? (this.net?.stairsHinted ?? false) : stairsHinted(this.world),
      secret: secrets?.hint ? this.room().secret?.chamber : undefined,
    });
    this.numbersView.draw(this.numbers.frame(performance.now()));
    this.minimap.show(!fightHidesMap(enemies, arena, self));
    this.minimap.draw(
      map.room,
      explored,
      everybody,
      ownSlot,
      map.places,
      calls.flatMap((call) => {
        const from = everybody.find((view) => view.slot === call.slot);
        return from
          ? [{ x: from.x, y: from.y, color: colorOf(call.slot), help: call.signal === "help" }]
          : [];
      }),
      map.wayDown,
      map.secret,
    );
    this.signals.draw(
      calls,
      everybody,
      middle,
      (slot) => this.nameOf(slot),
      (slot) => {
        const hero = views.find((h) => h.slot === slot);
        return hero && plightOf(hero, this.bell);
      },
      // One's own call asks for a Cleric only if there is one.
      (slot) =>
        slot === this.ownSlot()
          ? this.clericFor(views, slot)
          : this.ownClass() === HeroClass.Cleric,
    );

    const speech = this.talk.speech(room, self, this.time.now);
    this.village.draw(room, self, middle, speech, this.covered || this.over());
    this.floorkeeper.draw(
      this.keeperPlace(),
      self,
      middle,
      this.keeperSight(sight),
      this.covered || this.over() || this.reading,
      time,
    );

    this.hud.draw(this.ownState());
    this.drawHands(views, own, time);
    this.showPlace();
    this.chat.show(this.chatState());
    this.updateVoice();
    if (this.net?.status === "playing") this.picturesNote.show(this.net.pictures);
    this.pictures?.frame();
  }

  /** Why the player is not in the session. False if there is no reason, or the end screen says it. */
  private showTrouble(): boolean {
    const { net } = this;
    const status = this.unreachable ? "unreachable" : (net?.status ?? "playing");
    const told = status === "ended" && net?.summary !== undefined;
    const trouble = told
      ? undefined
      : troubleOf(status, net?.lostFor(), net?.dead, net?.slot !== undefined);
    this.trouble.show(trouble, status === "disconnected");
    if (net?.status === "connecting" && net.slot === undefined) loading.say(JOINING);
    else if (!this.online || this.unreachable || net) loading.hide();
    // Also behind the summary of a session that has ended.
    if ((trouble || told) && outForGood(status)) this.rest();
    return trouble !== undefined;
  }

  /**
   * The page may stay open for hours behind the summary, or the panel that says why the player is
   * out: drawn once a second, which still follows a change of the window, it leaves the computer to
   * other things.
   */
  private rest(): void {
    if (this.resting) return;
    this.resting = true;
    // Not within a frame: Phaser would then ask for the next one twice.
    setTimeout(() => this.game.loop.setFPSLimit(1));
  }

  private updateVoice(): void {
    const { net, voice } = this;
    if (!net || !voice) return;
    voice.setMuted(net.muted);
    this.audio.duck(voice.speaking.size > 0);
    this.mic.draw();
  }

  /** Sound waves beside the name over the hero of whoever is speaking. */
  private drawSpeaking(): void {
    this.waves.clear();
    for (const slot of this.voice?.speaking ?? []) {
      const name = this.names[slot];
      if (!name?.visible) continue;
      const x = name.x - name.displayWidth / 2 - 6;
      const y = name.y - name.displayHeight / 2;
      for (const [width, color] of [
        [6, 0x0a080b],
        [3, 0x9bff3d],
      ] as const) {
        this.waves.lineStyle(width, color);
        for (const radius of [4, 9, 14]) {
          this.waves.beginPath();
          this.waves.arc(x, y, radius, Math.PI * 0.75, Math.PI * 1.25);
          this.waves.strokePath();
        }
      }
    }
  }

  private chatState(): ChatState {
    const { net } = this;
    if (!this.online) return "alone";
    if (net?.slot === undefined) return "waiting";
    if (net.status !== "playing") return "closed";
    return net.muted ? "muted" : "open";
  }

  /** Nobody is tougher for a missing one where all four bosses fight. */
  private secretsThatCount(): number {
    return inCastingHall({ room: this.room() }) ? ALL_SECRETS : this.foundSecrets();
  }

  private foundSecrets(): number {
    return this.online ? (this.net?.secrets?.found ?? 0) : this.world.found;
  }

  /** What the player has to know of the session or the saved run, in the corner. */
  private notice(): string {
    const { net } = this;
    if (!this.online) return this.keeper?.notice ?? "";
    // Nothing to say while the join screen is up.
    const status = this.unreachable ? "unreachable" : (net?.status ?? "playing");
    return notice(status, net?.phase, net?.secondsLeft(), net?.begins);
  }

  private showPlace(): void {
    const { net } = this;
    const known = !this.online || net?.slot !== undefined;
    const level = this.room().level ?? 1;
    const leaving = this.cleared();
    const goingUp = this.online ? net?.goingUp : this.world.travel === -1;
    const perf = this.perf();
    const words = goal({
      level,
      boss: this.bossName(),
      exitOpen: this.exitOpen(),
      leaving,
      goingUp,
      host: this.net?.isHost,
      resting: !!this.net?.floor?.camp,
    });
    this.place.show(
      {
        name: known ? placeName(level) : "",
        goal: known ? words + perf : "",
        notice: this.notice(),
      },
      // Above ground there is nothing to be found.
      known && level > 0 && !net?.isHost
        ? { gold: this.lootState().gold, gear: this.ownGear() }
        : undefined,
    );
    const secrets = this.online ? net?.secrets : secretProgress(this.world);
    const shows = this.corner.shows(
      {
        seed: this.room().seed ?? 0,
        goal: known ? words : "",
        quests: this.quests.lines,
        found: secrets?.found ?? 0,
        beaten: secrets?.beaten ?? 0,
        hint: secrets?.hint ?? false,
        ring: !!secrets?.ring,
        boon: (this.online ? net?.boon.type : this.localHero?.shrine) ?? 0,
        camp: this.campState() !== undefined,
      },
      // The time a tab was in the background does not count: nobody saw it.
      Math.min(this.game.loop.rawDelta, 250),
    );
    // The frame times are there to be watched.
    this.place.fade(shows || perf !== "");
  }

  private perf(): string {
    const stats = this.meter.stats();
    if (!stats || measuring || !(this.stress || window.location.search.includes("perf"))) return "";
    return (
      `. Frame ${stats.mean.toFixed(1)} ms (p95 ${stats.p95.toFixed(1)})` +
      `  work ${this.workMs.toFixed(1)} ms`
    );
  }

  /** The own hero's numbers: from the world, or from what the server told this player. */
  private ownState(): OwnState | undefined {
    const right = this.mouse.rightSkill;
    if (!this.online) {
      const hero = this.localHero;
      if (!hero) return undefined;
      const ready = [...hero.skillCooldown, hero.potionCooldown, hero.dodgeCooldown];
      const { health, heroClass, resource, stealthTicks: stealth } = hero;
      return {
        health,
        most: maxHealth(hero),
        heroClass,
        resource,
        ready,
        potions: hero.potions,
        running: runningOf(hero),
        stealth,
        right,
        gear: hero.gear,
      };
    }
    const net = this.net;
    if (!net?.self) return undefined;
    const tick = net.timerTick();
    const ready = net.self.ready.map((at) => Math.max(at - tick, 0));
    const [fourth, ultimate] = net.self.running;
    return {
      health: net.health,
      most: net.mostHealth(net.slot ?? -1) ?? maxHealth(net),
      heroClass: net.heroClass,
      resource: net.self.resource,
      ready,
      potions: net.self.potions,
      running: [Math.max(fourth - tick, 0), Math.max(ultimate - tick, 0)],
      gear: net.self.gear,
      stealth: this.ownStealth(),
      right,
    };
  }

  /** Whether the own hero can drink right now. */
  private hasPotion(): boolean {
    const own = this.ownState();
    return !!own && own.potions > 0 && own.ready[5] === 0;
  }

  /** The arc or ring of an attack, on the floor; others' are faint so the own one reads. */
  private drawAction(hero: HeroView, own: boolean): void {
    const { attack, ranged, skills } = CLASSES[hero.heroClass];
    // Only what strikes or calls around the hero: the rest shows where it goes by itself.
    const near = skills.filter(
      (s) => (s.damage > 0 && !SHOWN.includes(s.action)) || s.action === Action.Taunt,
    );
    const shape = [...near, ...(ranged ? [] : [attack])].find((s) => s.action === hero.action);
    if (!shape) return;
    const color = colorOf(hero.slot);
    const half = Math.acos(shape.cos);
    const aim = Math.atan2(hero.aimY, hero.aimX);
    const steps = 24;
    const points = Array.from({ length: steps + 1 }, (_, i) => {
      const angle = aim - half + (2 * half * i) / steps;
      return toScreen(
        hero.x + Math.cos(angle) * shape.range,
        hero.y + Math.sin(angle) * shape.range,
      );
    });
    if (shape.cos > -1) points.push(toScreen(hero.x, hero.y));
    this.rings.fillStyle(color, own ? 0.15 : 0.05);
    this.rings.fillPoints(vectors(points), true);
    this.rings.lineStyle(2, color, own ? 0.55 : 0.2);
    this.rings.strokePoints(vectors(points), true, true);
  }

  /** The countdown over the own hero while unseen. */
  private drawStealth(own: HeroView | undefined): void {
    const left = this.ownStealth();
    this.stealthTime.setVisible(!!own && left > 0);
    if (!own || left <= 0) return;
    const at = toScreen(own.x, own.y);
    this.stealthTime
      .setText(`unseen ${Math.ceil(left * TICK_SECONDS)}`)
      .setPosition(at.x, at.y - 150);
  }

  /** Whether somebody other than this hero can heal: a Cleric on their feet and not just away. */
  private clericFor(views: readonly HeroView[], slot: number | undefined): boolean {
    const gone = (at: number): boolean =>
      this.net?.roster.some((p) => p.slot === at && p.away && !p.bot) ?? false;
    return views.some(
      (h) => h.heroClass === HeroClass.Cleric && h.slot !== slot && h.health > 0 && !gone(h.slot),
    );
  }

  /** The bell in the air, and the card that says what is wrong and what helps. */
  private drawPlights(views: readonly HeroView[], own: HeroView | undefined, time: number): void {
    const marked = views.find((hero) => hero.slot === this.bell?.slot);
    const here = !!this.room().arena?.bosses.includes(EnemyType.Clapper);
    this.plights.bell(here, this.bell, marked, own, time);
    this.plights.end();
    const left = this.online
      ? (this.net?.self?.ailmentUntil ?? 0) - (this.net?.timerTick() ?? 0)
      : (this.localHero?.ailmentTicks ?? 0);
    const card = plightCard(
      own,
      views,
      this.bell,
      left,
      (slot) => this.helpProgress.of(slot),
      (slot) => this.nameOf(slot),
      { potion: this.hasPotion(), cleric: this.clericFor(views, own?.slot) },
    );
    this.plightCard.show(this.covered || this.over() || watching ? undefined : card);
  }

  /** Seconds until the own hero gets up alone. */
  private ownWind(): number | undefined {
    if (this.online) {
      const until = this.net?.self?.windUntil ?? 0;
      if (until === 0) return undefined;
      return Math.max(Math.ceil((until - this.net!.timerTick()) / TICK_RATE), 0);
    }
    const hero = this.localHero;
    const left = hero ? windLeft(this.world, hero) : 0;
    return left > 0 ? Math.ceil(left / TICK_RATE) : undefined;
  }

  private localSummary(): RunSummary {
    const summary = summarise(this.world);
    return summary.won ? { ...summary, reward: startReward() } : summary;
  }

  private nameOf(slot: number): string {
    if (watching) return watching.nameOf(slot);
    if (TOUCH) return slot === this.ownSlot() ? "You" : `Healer ${slot}`;
    return (
      this.net?.roster.find((p) => p.slot === slot)?.name ??
      ((slot === this.ownSlot() && this.ownName) || `Player ${slot + 1}`)
    );
  }

  private bossName(): string | undefined {
    const boss = loneBoss(this.room().arena);
    return boss === undefined ? undefined : BOSSES[boss]?.name;
  }

  private exitOpen(): boolean {
    return this.online ? (this.net?.exitOpen ?? false) : this.world.exitOpen;
  }

  private cleared(): boolean {
    return this.online ? (this.net?.cleared ?? false) : this.world.clearedTicks > 0;
  }

  private ownHealth(): number | undefined {
    return this.online ? this.net?.health : this.localHero?.health;
  }

  private over(): boolean {
    if (!this.online) return this.world.result !== RunResult.None;
    // The team lead can pause the vote below the King, which stands on the end screen.
    const phase = this.net?.phase;
    return phase === "over" || (phase === "paused" && this.net?.offer !== undefined);
  }

  /** Around a downed hero: where to stand, and how far they are on the way up. */
  private drawRevive(hero: HeroView, time: number): void {
    const at = toScreen(hero.x, hero.y);
    const radius = ringWidth(REVIVE_RANGE);
    // Gold says where to stand, green that it works.
    const color = hero.revive > 0 ? RING_COLORS.green : RING_COLORS.gold;
    this.revives.ring({ at, radius, color, full: hero.revive, way: 0.7 }, time / 1000);
  }

  /** A small mark where the hero is walking to. */
  private drawDestination(): void {
    if (!this.mouse.destination) return;
    const at = toScreen(this.mouse.destination.x, this.mouse.destination.y);
    this.rings.lineStyle(2, 0xffffff, 0.7);
    this.rings.strokeEllipse(at.x, at.y, 24, 12);
  }

  /** At both stairs: the ring to gather in, in as many parts as heroes are needed, and a sign. */
  /** Heroes standing together: their names go one above the other. */
  private spreadNameTags(): void {
    const shown = this.names.filter((name) => name.visible);
    const heights = spreadNames(
      shown.map((name) => ({
        x: name.x,
        y: name.y,
        width: name.displayWidth,
        height: name.displayHeight,
      })),
    );
    for (const [i, name] of shown.entries()) name.y = heights[i]!;
  }

  private drawStairs(
    heroes: readonly HeroView[],
    own: HeroView | undefined,
    fighting: boolean,
    time: number,
  ): void {
    const room = this.room();
    const open = this.exitOpen() || this.cleared();
    const departing = this.departState().depart > 0;
    this.scenery.openStairs(open);
    const present = heroes.filter((hero) => this.counts(hero.slot));
    for (const way of ["up", "down"] as const) {
      const at = way === "down" ? room.exit : this.isTop(room) ? undefined : room.up;
      const sign = this.signs[way];
      const near = at && own && Math.hypot(own.x - at.x, own.y - at.y) < STAIRS_NEAR;
      sign.setVisible(!!near && !fighting);
      if (!at) continue;
      const last = way === "down" && leadsToHall(room.level);
      const locked = way === "up" && (departing || !wayUp(room));
      const usable = !locked && (way === "up" || open);
      const party = gathering(at, present);
      if (last) party.needed = 1;
      const middle = toScreen(at.x, at.y);
      if (near)
        sign
          .setText(
            locked
              ? lockedSign(departing)
              : last
                ? lastStairsSign(
                    usable,
                    party,
                    departing,
                    this.bossName(),
                    // Below the King nothing is left to be fetched.
                    (room.level === LAST_FLOOR
                      ? [missingLine(this.foundSecrets()), cardLine(this.questState())]
                      : []
                    )
                      .filter((line) => line !== "")
                      .join("\n"),
                    room.level !== LAST_FLOOR,
                  )
                : stairsSign(way, usable, party, !!own?.ready, this.bossName()),
          )
          .setPosition(middle.x, middle.y + 62);
      if (!usable) continue;
      const color = way === "up" ? WAY_UP_COLOR : WAY_DOWN_COLOR;
      const radius = ringWidth(EXIT_RADIUS);
      const ring = { at: middle, radius, color, way: near ? 0.7 : 0.4 };
      this.gather.parts(ring, party.here, party.needed, time / 1000);
    }
    this.gather.done();
  }

  private drawGhost(at: Point | undefined, time: number): void {
    const lift = at ? stepHeight(this.room(), this.exitOpen() || this.cleared(), at) : 0;
    const label = this.ghost.draw(at, lift, time);
    if (SOLO_APP || !at || !label) return;
    this.names[HOST_SLOT]!.setText(`${this.nameOf(HOST_SLOT)} (host)`)
      .setPosition(label.x, label.y)
      .setDepth(at.x + at.y + 0.5)
      .setVisible(true);
  }

  /** The figure, its cloth in the player's colour, its health and labels. */
  private drawHero(hero: HeroView, depth: number, time: number): void {
    const body = this.bodies[hero.slot];
    const g = this.aims[hero.slot];
    if (!body || !g) return;
    const feet = toScreen(hero.x, hero.y);
    feet.y -= stepHeight(this.room(), this.exitOpen() || this.cleared(), hero);
    const look = toScreen(hero.aimX, hero.aimY);
    const memory = (this.heroMemory[hero.slot] ??= newHero(hero.x, hero.y));
    // The way it has moved since the last frame, on screen.
    const moved = toScreen(hero.x - memory.x, hero.y - memory.y);
    const heading = moved.x || moved.y ? facing(moved.x, moved.y) : undefined;
    const aimed = facing(look.x, look.y);
    const leap = this.leaps.of(hero, () => this.enemyViews().enemies, time);
    const off = toScreen(leap.x, leap.y);
    const at = { x: feet.x + off.x, y: feet.y + off.y, depth: depth + leap.x + leap.y };
    this.dressHero(hero, body, { ...at, aim: aimed, heading }, time);
    const lifted = this.plights.bellShown || this.effects.hammerShown || this.hall.embersShown;
    g.setDepth(labelDepth(depth - 0.5, lifted));
    this.plights.onHero(hero.ailment, feet.x, feet.y, depth, time);
    const help = hero.ailment ? this.helpProgress.of(hero.slot) : 0;
    this.plights.icon(plightOf(hero, this.bell), feet.x, feet.y, help, time);
    const { most } = hero;
    // A Cleric always sees how everybody is. On a phone the faces say it, and this only what is urgent.
    const shows = TOUCH
      ? hero.slot !== this.ownSlot() && hero.health > 0 && hero.health <= most * LOW
      : hero.health < most || this.ownClass() === HeroClass.Cleric;
    if (shows) {
      // Above the name, and only when there is something to worry about.
      const top = feet.y - 139;
      g.fillStyle(0x000000, 0.75);
      g.fillRect(feet.x - 25, top - 1, 50, 8);
      g.fillStyle(hero.health > most / 3 ? 0x7ddc5a : 0xd8602f, 1);
      g.fillRect(feet.x - 24, top, (48 * hero.health) / most, 6);
    }
    const entry = this.net?.roster.find((p) => p.slot === hero.slot);
    const name = this.nameOf(hero.slot);
    // Where classes are chosen everybody sees what the party still lacks.
    const role = this.room().level === 0 ? `, ${LOOKS[hero.heroClass].name}` : "";
    this.names[hero.slot]?.setText(
      `${name}${role}${entry?.bot ? " (bot)" : entry?.away ? " (away)" : ""}`,
    );
    this.names[hero.slot]
      ?.setPosition(feet.x, feet.y - 108)
      .setDepth(labelDepth(depth + 0.5, lifted))
      // On a phone the colours tell the healers apart; what is carried still shows beside the name.
      .setAlpha(TOUCH ? 0 : 1)
      .setVisible(true);
  }

  /** The figure with its cloth, weapon and armour; nothing of it until its picture is there. */
  private dressHero(
    hero: HeroView,
    body: Phaser.GameObjects.Image,
    at: { x: number; y: number; depth: number; aim: number; heading: number | undefined },
    time: number,
  ): void {
    const art = heroArt(this, hero.heroClass);
    const cloth = this.cloths[hero.slot];
    if (!art) {
      body.setVisible(false);
      cloth?.setVisible(false);
      this.gear.hide(hero.slot);
      return;
    }
    const { figure, page, canvas } = art;
    const { depth, aim, heading } = at;
    const seen = { ...hero, aim, ...(heading === undefined ? {} : { heading }) };
    const pose = heroPose(this.heroMemory[hero.slot]!, seen, time, figure, heroStride(canvas));
    const frame = frameName(figure, pose);
    const alpha = hero.hidden ? HIDDEN_ALPHA : 1;
    fit(body.setTexture(page, frame))
      .setPosition(at.x, at.y)
      .setDepth(depth)
      .setAlpha(alpha)
      .setTint(hero.ailment === Ailment.Snuffed ? DARK_TINT : 0xffffff)
      .setVisible(true);
    if (cloth)
      fit(cloth.setTexture(page, `${frame}_c`))
        .setPosition(at.x, at.y)
        .setAlpha(alpha)
        .setDepth(depth + 0.0001)
        // Without WebGL there is no tint, and untinted cloth would make all heroes alike.
        .setVisible(this.scenery.possible);
    this.gear.show(hero.slot, figure, hero.looks, pose, body);
  }
}

/** What fiends send out, as against the heroes' own. */
const isShot = (kind: number): boolean =>
  kind === Missile.Spore || Object.values(Marked).some((marked) => marked === kind);

const classOf = (variant: number | undefined): HeroClassValue =>
  isHeroClass(variant) ? variant : HeroClass.Warrior;

function vectors(points: ReadonlyArray<{ x: number; y: number }>): Phaser.Math.Vector2[] {
  return points.map((p) => new Phaser.Math.Vector2(p.x, p.y));
}

/** The bots come only with the dev server: the build leaves out what is behind `DEV`. */
async function loadWatch(): Promise<void> {
  if (!import.meta.env.DEV || wantsOnline()) return;
  if (!new URLSearchParams(window.location.search).has("watch")) return;
  watching = new (await import("./watch")).Watch();
}

Promise.all([loadFonts(), loadWatch()])
  .then(
    () =>
      new Phaser.Game({
        type: Phaser.AUTO,
        parent: "game",
        width: SCREEN_WIDTH,
        height: SCREEN_HEIGHT,
        backgroundColor: "#050508",
        render: { antialias: true, maxLights: 16 },
        scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
        // On a phone a finger on a button is not one on the floor, which takes one at a time.
        input: { windowEvents: !TOUCH },
        scene: [GameScene],
      }),
  )
  .catch(couldNotStart);
