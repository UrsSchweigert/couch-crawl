/** What the team lead can tick, and which quests it switches on: the bits of `Quest` in packages/sim. */
export const QUEST_CHOICES = [
  {
    mask: 1 << 0,
    name: "Free the Fifty",
    text: "Free fifty prisoners over nine floors. Keys come from the big fiends.",
  },
  {
    mask: 1 << 1,
    name: "The Sealed Doors",
    text: "Three sealed doors. Find the keys that fit, and turn them together.",
  },
  {
    // One tick for the quests of all four bosses.
    mask: 0b111100,
    name: "The King's Staff",
    text: "Do each boss a small favour before you meet it.",
  },
] as const;
