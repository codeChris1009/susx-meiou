import { describe, expect, it } from "vitest"

import { site } from "@/site"
import { socialImage } from "./social"

const imageOf = (repo?: string) =>
  (socialImage(repo) as { property?: string; content: string }[]).find(
    (tag) => tag.property === "og:image"
  )?.content

describe("socialImage", () => {
  it("names the portfolio's own picture by its full address", () => {
    expect(imageOf()).toBe(`${site.url}/og/susx-meiou.jpg`)
  })

  it("names a work's picture when it has one", () => {
    expect(imageOf("fovea")).toBe(`${site.url}/og/fovea.jpg`)
  })

  it("falls back to the portfolio's for a work without one", () => {
    expect(imageOf("no-such-repo")).toBe(`${site.url}/og/susx-meiou.jpg`)
  })
})
