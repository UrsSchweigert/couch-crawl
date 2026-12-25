import js from "@eslint/js";
import tseslint from "typescript-eslint";
import prettier from "eslint-config-prettier";

export default tseslint.config(
  {
    ignores: [
      "**/dist/**",
      "**/dist-e2e/**",
      "node_modules/**",
      ".claude/worktrees/**",
      // The web pages copied into the native projects.
      "apps/mobile/{android,ios}/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  prettier,
  {
    // Rule 2: the simulation stays pure and deterministic.
    files: ["packages/sim/src/**/*.ts"],
    rules: {
      "no-restricted-properties": [
        "error",
        { object: "Math", property: "random", message: "Use the seeded RNG." },
        { object: "Date", property: "now", message: "No wall clock in the simulation." },
      ],
    },
  },
);
