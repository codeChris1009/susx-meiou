import { existsSync, readdirSync } from "node:fs"
import { describe, expect, it } from "vitest"

import taken from "../src/data/shots.json" with { type: "json" }
import { shotPath } from "../src/lib/assets.ts"
import { isBlank } from "./shot-check.ts"

/** A picture of `size` pixels of one grey, with the first `lit` of them white */
const picture = (size: number, grey: number, lit = 0) =>
  Array.from({ length: size }, (_, i) => {
    const light = i < lit ? 255 : grey
    return [light, light, light, 255]
  }).flat()

describe("isBlank", () => {
  it.each([0, 18, 255])("takes one flat colour (%i) for nothing drawn", (g) => {
    expect(isBlank(picture(1000, g))).toBe(true)
  })

  it("takes a dark page with a little writing for a page", () => {
    expect(isBlank(picture(1000, 18, 20))).toBe(false)
  })
})

describe("the pictures", () => {
  const folder = new URL("../public/og/", import.meta.url)

  it("has a file for every picture the list names, and no other", () => {
    expect(existsSync(folder)).toBe(true)
    expect(readdirSync(folder).sort()).toEqual(
      Object.keys(taken)
        .map((repo) => shotPath(repo).replace("/og/", ""))
        .sort()
    )
  })
})
