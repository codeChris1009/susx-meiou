import { describe, expect, it } from "vitest"

import { pageIn } from "./language-menu"

describe("pageIn", () => {
  it("keeps the reader's section on the other language's page", () => {
    expect(pageIn("fr", "works")).toBe("/fr/#works")
    expect(pageIn("en-US", "gallery")).toBe("/#gallery")
  })

  it("opens the page's top when no section is on screen", () => {
    expect(pageIn("zh-TW", null)).toBe("/zh-TW/")
    expect(pageIn("en-US")).toBe("/")
  })
})
