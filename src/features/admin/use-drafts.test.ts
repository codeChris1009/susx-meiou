import { describe, expect, it } from "vitest"

import type { Draft } from "./api"
import { overridesOf } from "./use-drafts"

const draft = (key: string, locale: string, text: string): Draft => ({
  key,
  locale,
  text,
  saved_at: "2026-12-09T12:00:00.000Z",
  published: "Published",
  stale: false,
})

describe("overridesOf", () => {
  it("shows every draft in its language, and what is typed over them", () => {
    const drafts = [
      draft("hero.title", "zh-TW", "草稿"),
      draft("nav.contact", "zh-TW", "聯絡我"),
      draft("hero.title", "en-US", "Draft"),
    ]
    expect(
      overridesOf(drafts, {
        key: "hero.title",
        locale: "zh-TW",
        text: "打字中",
      })
    ).toEqual({
      "zh-TW": { "hero.title": "打字中", "nav.contact": "聯絡我" },
      "en-US": { "hero.title": "Draft" },
    })
    expect(overridesOf([], null)).toEqual({})
  })

  it("keeps a key or language named like an object's own as data", () => {
    const shown = overridesOf([draft("__proto__", "__proto__", "x")], null)
    expect(Object.getPrototypeOf(shown)).toBe(Object.prototype)
    expect(Object.hasOwn(shown, "__proto__")).toBe(true)
    expect(Object.hasOwn(shown["__proto__"]!, "__proto__")).toBe(true)
  })
})
