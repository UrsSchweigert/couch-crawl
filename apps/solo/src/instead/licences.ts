/**
 * Everything the app ships that others have made. The texts are the files that came with it, not
 * copies; only the terms of the projects behind Phaser's parts had to be fetched. A library or a
 * font that is new in the app fails test/licences.test.ts until it is here.
 */
import type { Licence } from "../../../game/src/licences";
import alegreya from "../../../admin/src/theme/alegreya-sans-OFL.txt?url&no-inline";
import grenze from "../../../game/src/theme/grenze-gotisch-OFL.txt?url&no-inline";
import haptics from "../../../../node_modules/@capacitor/haptics/LICENSE?url&no-inline";
import capacitor from "../../../../node_modules/@capacitor/ios/LICENSE?url&no-inline";
import events from "../../../../node_modules/eventemitter3/LICENSE?url&no-inline";
import phaser from "../../../../node_modules/phaser/LICENSE.md?url&no-inline";
import phaserParts from "../../licences/phaser-parts.txt?url&no-inline";
import phaserProjects from "../../licences/phaser-projects.txt?url&no-inline";

export const licences: readonly Licence[] = [
  { name: "Phaser 4", about: "The game engine. MIT License", file: phaser },
  {
    name: "Parts of Phaser",
    about: "Matter.js, Earcut, Simplify.js and others",
    file: phaserParts,
  },
  {
    name: "The projects behind those parts",
    about: "three.js, gl-matrix, Pixi and others, each with its own terms",
    file: phaserProjects,
  },
  { name: "EventEmitter3", about: "Used by Phaser. MIT License", file: events },
  { name: "Capacitor", about: "Runs the game as an app. MIT License", file: capacitor },
  { name: "Capacitor Haptics", about: "The vibration. MIT License", file: haptics },
  { name: "Alegreya Sans", about: "A font. SIL Open Font License 1.1", file: alegreya },
  {
    name: "Grenze Gotisch",
    about: "The font of the titles. SIL Open Font License 1.1",
    file: grenze,
  },
  {
    name: "Everything else",
    about:
      "The story, the figures, the pictures, the sounds and the music were made for Wickwardens.",
  },
];
