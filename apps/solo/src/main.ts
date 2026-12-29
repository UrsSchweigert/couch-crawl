/** The start of the app: the start screen for fingers, and then the game of apps/game, alone. */
import { startForFingers } from "../../game/src/phoneStart";

// The app has the whole screen already.
startForFingers(() => Promise.resolve(), true);
