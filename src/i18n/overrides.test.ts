import { afterEach, describe, expect, it, vi } from "vitest"

import type { Messages } from "./i18n"
import {
  applyOverrides,
  NO_OVERRIDES,
  overrides,
  setOverrides,
  subscribe,
} from "./overrides"

const messages = {
  "meta.title": "Alan's work",
  "nav.contact": "Contact",
} as unknown as Messages

afterEach(() => setOverrides(NO_OVERRIDES))

describe("the overrides store", () => {
  it("starts empty, as a visitor's tab stays", () => {
    expect(overrides()).toBe(NO_OVERRIDES)
  })

  it("tells each listener of a change until it unsubscribes", () => {
    const listener = vi.fn()
    const unsubscribe = subscribe(listener)
    const next = { "zh-TW": { "nav.contact": "聯絡" } }
    setOverrides(next)
    expect(overrides()).toBe(next)
    expect(listener).toHaveBeenCalledOnce()
    unsubscribe()
    setOverrides(NO_OVERRIDES)
    expect(listener).toHaveBeenCalledOnce()
  })
})

describe("applyOverrides", () => {
  it("gives the messages themselves back when nothing replaces them", () => {
    expect(applyOverrides(messages, undefined)).toBe(messages)
  })

  it("replaces the keys it names and leaves the rest", () => {
    expect(applyOverrides(messages, { "nav.contact": "Write to me" })).toEqual({
      "meta.title": "Alan's work",
      "nav.contact": "Write to me",
    })
    expect(messages["nav.contact" as keyof Messages]).toBe("Contact")
  })

  it("leaves out keys the page does not carry, and the object's own names", () => {
    const shown = applyOverrides(messages, {
      "case.fovea.title": "Fovea",
      constructor: "Nope",
    })
    expect(shown).toEqual(messages)
    expect(Object.hasOwn(shown, "case.fovea.title")).toBe(false)
    expect(Object.hasOwn(shown, "constructor")).toBe(false)
  })
})
