/**
 * Holds the CSS to the design tokens (docs/cv-site-design.md §13). Only src/theme/tokens.css, written from
 * src/theme/tokens.ts, carries raw values; every other stylesheet reads them as custom properties.
 */
import { primitives } from "./src/theme/tokens.ts"

/** A colour function given its channels as numbers; one built from tokens, such as oklch(var(--l) ...), is fine */
const literalColour =
  /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(\s*(?:from\s+)?[\d.]/
/** A primitive read directly: feature styles read the semantic and component tiers */
const primitive = new RegExp(
  `var\\(--(?:${[...primitives().keys()].join("|")})\\)`
)

/** @type {import("stylelint").Config} */
export default {
  ignoreFiles: ["src/theme/tokens.css", "build/**", "dist/**", "public/**"],
  rules: {
    "color-no-hex": true,
    "color-named": "never",
    "declaration-property-value-disallowed-list": {
      "/.*/": [literalColour, primitive],
    },
    // Lengths in rem follow the reader's text size; a hairline that must stay one device line is a token
    "unit-disallowed-list": ["px"],
    "declaration-property-value-allowed-list": {
      "z-index": [/^var\(--z-[a-z]+\)$/],
    },
    "function-disallowed-list": ["cubic-bezier"],
  },
}
