/** Keeps src/theme/tokens.css generated from src/theme/tokens.ts, and the palette to its rules */
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { format, resolveConfig } from "prettier"
import { describe, expect, it } from "vitest"

import { primitive, resolve, semantic } from "../src/theme/tokens.ts"
import { TOKENS_CSS, tokensCss } from "./tokens-css.ts"

const css = readFileSync(TOKENS_CSS, "utf8")
// The 404 page is static, outside the bundle, so it repeats a few palette values by hand
const notFound = readFileSync(
  new URL("../public/404.css", import.meta.url),
  "utf8"
).toLowerCase()
const paperInkMetal = [
  ...Object.values(primitive.meiou),
  ...Object.values(primitive.metal.light),
  ...Object.values(primitive.metal.dark),
]

describe("tokens", () => {
  it("writes tokens.css from tokens.ts: run pnpm tokens after changing a token", async () => {
    const filepath = fileURLToPath(TOKENS_CSS)
    const expected = await format(tokensCss(), {
      ...(await resolveConfig(filepath)),
      filepath,
    })
    expect(css).toBe(expected)
  })

  it("declares every custom property the stylesheet reads", () => {
    const declared = new Set([...css.matchAll(/--([\w-]+):/g)].map((m) => m[1]))
    for (const [, name] of css.matchAll(/var\(--([\w-]+)\)/g))
      expect(declared, `--${name}`).toContain(name)
  })

  it("resolves the theme colour the browser paints before the page", () => {
    expect(resolve(semantic.light.background)).toBe(primitive.meiou[100])
    expect(resolve(semantic.dark.background)).toBe(primitive.meiou[950])
    expect(() => resolve(semantic.light["muted-foreground"])).toThrow()
  })

  it("keeps the 404 page on palette values", () => {
    const used = notFound.match(/#[0-9a-f]{6}\b/g) ?? []
    expect(used.length).toBeGreaterThan(0)
    for (const hex of used) expect(paperInkMetal, hex).toContain(hex)
  })

  it("never uses pure white or pure black for paper, ink or metal", () => {
    expect(paperInkMetal).not.toContain("#ffffff")
    expect(paperInkMetal).not.toContain("#000000")
  })
})
