import { describe, expect, it } from "vitest"

import { type CardEvent, type CardState, step } from "./card"

/** The state after a run of events from closed */
const after = (...events: CardEvent[]) =>
  events.reduce<CardState>((state, event) => step(state, event).state, "closed")

describe("a CV card", () => {
  it("peeks while the pointer or focus is on its fact, and goes when they leave", () => {
    expect(step("closed", "enter")).toEqual({ state: "peek", show: true })
    expect(step("peek", "leave")).toEqual({ state: "closed", hide: true })
  })

  it("pins a peeking card on a press, holding the browser's toggle back", () => {
    expect(step("peek", "press")).toEqual({ state: "pinned", prevent: true })
    expect(after("enter", "press", "leave")).toBe("pinned")
  })

  it("leaves a press on a closed or pinned card to the browser's toggle", () => {
    expect(step("closed", "press")).toEqual({ state: "pinned" })
    expect(step("pinned", "press")).toEqual({ state: "closed" })
  })

  it("closes whenever the browser dismisses it", () => {
    for (const state of ["closed", "peek", "pinned"] as const)
      expect(step(state, "dismissed")).toEqual({ state: "closed" })
    expect(after("press", "dismissed", "enter")).toBe("peek")
  })

  it("does not reopen or close a pinned card on hover", () => {
    expect(step("pinned", "enter")).toEqual({ state: "pinned" })
    expect(step("pinned", "leave")).toEqual({ state: "pinned" })
  })
})
