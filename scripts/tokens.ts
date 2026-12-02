/** Writes src/theme/tokens.css from src/theme/tokens.ts, laid out by the project's Prettier config */
import { writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { format, resolveConfig } from "prettier"

import { TOKENS_CSS, tokensCss } from "./tokens-css.ts"

const filepath = fileURLToPath(TOKENS_CSS)
const css = await format(tokensCss(), {
  ...(await resolveConfig(filepath)),
  filepath,
})
writeFileSync(filepath, css)
console.log(
  `tokens: wrote ${css.split("\n").length} lines to src/theme/tokens.css`
)
