import { describe, expect, it } from "vitest"

import {
  adminTab,
  forget,
  remember,
  returning,
  signedIn,
  withoutSwitch,
  withSwitch,
} from "./flag"

/** A tab's storage, in memory */
function memory(): Storage {
  const items = new Map<string, string>()
  return {
    get length() {
      return items.size
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => void items.delete(key),
    setItem: (key, value) => void items.set(key, value),
  }
}

describe("the admin switch", () => {
  it("opens the mode for ?admin, with or without a value, and for nothing else", () => {
    expect(adminTab("?admin", null)).toBe(true)
    expect(adminTab("?p=3&admin=back", null)).toBe(true)
    expect(adminTab("?p=3", null)).toBe(false)
    expect(adminTab("?administrator", null)).toBe(false)
    expect(adminTab("", null)).toBe(false)
  })

  it("keeps the mode in a tab that signed in, until it signs out", () => {
    const tab = memory()
    expect(adminTab("", tab)).toBe(false)
    remember(tab)
    expect(signedIn(tab)).toBe(true)
    expect(adminTab("", tab)).toBe(true)
    forget(tab)
    expect(adminTab("", tab)).toBe(false)
  })

  it("does without a storage the browser refuses to fill", () => {
    const full: Storage = {
      ...memory(),
      setItem: () => {
        throw new DOMException("full", "QuotaExceededError")
      },
    }
    expect(() => remember(full)).not.toThrow()
    expect(signedIn(full)).toBe(false)
  })

  it("knows the way back from signing in", () => {
    expect(returning("?admin=back")).toBe(true)
    expect(returning("?admin")).toBe(false)
    expect(returning("")).toBe(false)
  })

  it("sets and drops the switch, keeping the rest of the address", () => {
    expect(withSwitch("https://example.com/cases/fovea/?p=3#top", "back")).toBe(
      "https://example.com/cases/fovea/?p=3&admin=back#top"
    )
    expect(
      withoutSwitch("https://example.com/cases/fovea/?p=3&admin=back#top")
    ).toBe("https://example.com/cases/fovea/?p=3#top")
    expect(withoutSwitch("https://example.com/?admin")).toBe(
      "https://example.com/"
    )
  })
})
