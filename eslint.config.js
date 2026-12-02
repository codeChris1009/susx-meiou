import js from "@eslint/js"
import globals from "globals"
import reactHooks from "eslint-plugin-react-hooks"
import reactRefresh from "eslint-plugin-react-refresh"
import tseslint from "typescript-eslint"
import { defineConfig, globalIgnores } from "eslint/config"

/** A colour written as a value: feature code takes its colours from src/theme/tokens.ts (docs/cv-site-design.md §13) */
const COLOUR = "Colours come from src/theme/tokens.ts"
const colourFunction = String.raw`\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(`

export default defineConfig([
  // api/ is Python; its vendored packages carry JavaScript that is not ours to lint
  globalIgnores(["dist", "build", ".react-router", "api"]),
  {
    files: ["**/*.{ts,tsx}"],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      "react-refresh/only-export-components": "off",
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/theme/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: String.raw`Literal[value=/^#(?:[\da-fA-F]{3,4}|[\da-fA-F]{6}|[\da-fA-F]{8})$/]`,
          message: COLOUR,
        },
        { selector: `Literal[value=/${colourFunction}/]`, message: COLOUR },
        {
          selector: `TemplateElement[value.raw=/${colourFunction}/]`,
          message: COLOUR,
        },
        {
          selector: String.raw`Literal[raw=/^0x[\da-fA-F]{6}$/]`,
          message: COLOUR,
        },
      ],
    },
  },
])
