import { describe, expect, it } from "vitest"

import { flawOf, placeholders, TEXT_LENGTH } from "./text"
import type { Translation } from "./translation"

const files = import.meta.glob<Record<string, string | Translation>>(
  "./messages/*.json",
  { eager: true, import: "default" }
)

describe("placeholders", () => {
  it("names a message's placeholders in order, each time it uses one", () => {
    expect(placeholders("{role} {name}'s work, by {name}")).toEqual([
      "name",
      "name",
      "role",
    ])
    expect(placeholders("No placeholders, not even {this one}")).toEqual([])
  })
})

describe("flawOf", () => {
  it("passes a text of plain words, paragraphs where the message has them, and its placeholders", () => {
    expect(flawOf("Selected work, {year}", "Selected work {year}")).toBeNull()
    expect(flawOf("One.\n\nTwo.\n\nThree.", "One.\n\nTwo.")).toBeNull()
    expect(flawOf("選集", "Works")).toBeNull()
  })

  it("refuses a text of nothing but white space", () => {
    expect(flawOf("", "Works")).toBe("empty")
    expect(flawOf(" \n ", "Works\n\nmore")).toBe("empty")
  })

  it("counts characters, not UTF-16 code units, against the longest a draft may be", () => {
    expect(flawOf("a".repeat(TEXT_LENGTH), "a")).toBeNull()
    expect(flawOf("a".repeat(TEXT_LENGTH + 1), "a")).toBe("length")
    expect(flawOf("\u{1d49c}".repeat(TEXT_LENGTH), "a")).toBeNull()
  })

  it("refuses white space at either end", () => {
    expect(flawOf(" Works", "Works")).toBe("spaces")
    expect(flawOf("Works\n", "Works\n\nmore")).toBe("spaces")
  })

  it.each([
    ["a null", "\u{0}"],
    ["a tab", "\t"],
    ["a carriage return", "\r"],
    ["a delete", "\u{7f}"],
    ["a C1 next line", "\u{85}"],
    ["a right-to-left override", "\u{202e}"],
    ["a left-to-right isolate", "\u{2066}"],
    ["a right-to-left mark", "\u{200f}"],
    ["a line separator", "\u{2028}"],
    ["a paragraph separator", "\u{2029}"],
  ])("refuses %s inside the text", (_, odd) => {
    expect(flawOf(`Wo${odd}rks`, "Works")).toBe("control")
  })

  it("refuses the ideographic full stop the repository's files leave out", () => {
    expect(flawOf("作品\u{3002}", "Works")).toBe("period")
  })

  it("refuses a line break in a message of one line", () => {
    expect(flawOf("Wo\nrks", "Works")).toBe("newline")
  })

  it("holds a text to the published text's placeholders, each as many times", () => {
    expect(flawOf("Selected work", "Selected work {year}")).toBe("placeholders")
    expect(flawOf("Work {years}", "Work {year}")).toBe("placeholders")
    expect(flawOf("{year} to {year}", "Work {year}")).toBe("placeholders")
    expect(flawOf("{name}, {role}", "{role} {name}")).toBeNull()
  })

  it("names the first flaw in its order", () => {
    expect(flawOf(" \u{3002}", "Works")).toBe("spaces")
  })

  it("passes every message as the site publishes it, so saving one unchanged is never refused", () => {
    const texts = Object.entries(files).flatMap(([path, file]) =>
      Object.entries(file).map(
        ([key, entry]) =>
          [
            `${path} ${key}`,
            typeof entry === "string" ? entry : entry.text,
          ] as const
      )
    )
    expect(texts.length).toBeGreaterThan(1000)
    expect(
      texts.filter(([, text]) => flawOf(text, text) !== null).map(([at]) => at)
    ).toEqual([])
  })
})
