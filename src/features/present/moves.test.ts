import { describe, expect, it } from "vitest"

import { type Press, moveFor, sectionStarts, slideFrom } from "./moves"

const press = (key: string, more: Partial<Press> = {}): Press => ({
  key,
  shiftKey: false,
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  ...more,
})

describe("slideFrom", () => {
  it("reads ?p=N counted from one", () => {
    expect(slideFrom("3", 10)).toBe(2)
  })

  it("opens the first slide for a missing or unreadable number", () => {
    expect(slideFrom(null, 10)).toBe(0)
    expect(slideFrom("", 10)).toBe(0)
    expect(slideFrom("two", 10)).toBe(0)
    expect(slideFrom("1.5", 10)).toBe(0)
  })

  it("keeps a number out of range inside the deck", () => {
    expect(slideFrom("0", 10)).toBe(0)
    expect(slideFrom("-4", 10)).toBe(0)
    expect(slideFrom("99", 10)).toBe(9)
  })
})

describe("sectionStarts", () => {
  it("finds where each section starts, skipping slides with none", () => {
    expect(sectionStarts([null, "a", "a", "b", "c", "c"])).toEqual([1, 3, 4])
  })
})

describe("moveFor", () => {
  const starts = [1, 3, 6]

  it("steps forward and back, and stays inside the deck", () => {
    expect(moveFor(press("ArrowRight"), 2, 8, starts)).toEqual({
      kind: "go",
      to: 3,
    })
    expect(moveFor(press("PageUp"), 2, 8, starts)).toEqual({
      kind: "go",
      to: 1,
    })
    expect(moveFor(press("ArrowRight"), 7, 8, starts)).toEqual({
      kind: "go",
      to: 7,
    })
    expect(moveFor(press("ArrowLeft"), 0, 8, starts)).toEqual({
      kind: "go",
      to: 0,
    })
  })

  it("turns Space backwards with Shift", () => {
    expect(moveFor(press(" "), 2, 8, starts)).toEqual({ kind: "go", to: 3 })
    expect(moveFor(press(" ", { shiftKey: true }), 2, 8, starts)).toEqual({
      kind: "go",
      to: 1,
    })
  })

  it("jumps to the ends with Home and End", () => {
    expect(moveFor(press("Home"), 5, 8, starts)).toEqual({ kind: "go", to: 0 })
    expect(moveFor(press("End"), 5, 8, starts)).toEqual({ kind: "go", to: 7 })
  })

  it("jumps to a section with its number, and ignores a number past the last", () => {
    expect(moveFor(press("2"), 0, 8, starts)).toEqual({ kind: "go", to: 3 })
    expect(moveFor(press("4"), 0, 8, starts)).toBeNull()
    expect(moveFor(press("0"), 0, 8, starts)).toBeNull()
  })

  it("leaves, goes full screen, and opens the speaker view", () => {
    expect(moveFor(press("Escape"), 0, 8, starts)).toEqual({ kind: "exit" })
    expect(moveFor(press("f"), 0, 8, starts)).toEqual({ kind: "fullscreen" })
    expect(moveFor(press("p"), 0, 8, starts)).toEqual({ kind: "speaker" })
  })

  it("leaves keys held with Ctrl, Alt or Meta to the browser", () => {
    expect(moveFor(press("ArrowLeft", { altKey: true }), 2, 8, starts)).toBe(
      null
    )
    expect(moveFor(press("f", { metaKey: true }), 2, 8, starts)).toBeNull()
    expect(moveFor(press("1", { ctrlKey: true }), 2, 8, starts)).toBeNull()
  })
})
