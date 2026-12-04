import { describe, expect, it } from "vitest"

import { CASES } from "@/features/cases/cases"
import { messagesFor } from "@/i18n/messages"
import { LIVE } from "@/i18n/locales"

import { caseSlides, isShort } from "./case-slides"
import { sectionStarts } from "./moves"

describe("caseSlides", () => {
  const cases = LIVE.flatMap((l) =>
    CASES.map((study) => [l.tag, study.slug, study] as const)
  )

  it.each(cases)(
    "%s %s opens on a cover and keeps every chapter, word and decision of the page",
    (tag, slug, study) => {
      const messages: Record<string, string> = messagesFor(tag, slug)
      const read = (key: string) => messages[key] ?? ""
      const slides = caseSlides(study, read)
      expect(slides[0]?.kind).toBe("cover")
      for (const chapter of study.chapters) {
        const text = slides
          .filter((s) => s.kind === "text" && s.chapter === chapter)
          .map((s) => (s.kind === "text" ? s.text : ""))
        expect(text.join("\n\n")).toBe(
          read(`case.${slug}.${chapter}.body`).replace(/\n{2,}/g, "\n\n")
        )
      }
      expect(slides.filter((s) => s.kind === "diagram")).toHaveLength(1)
      expect(
        slides.flatMap((s) => (s.kind === "decision" ? [s.n] : []))
      ).toEqual(Array.from({ length: study.decisions }, (_, i) => i + 1))
    }
  )

  it.each(CASES.map((c) => [c.slug, c] as const))(
    "%s numbers its sections as the page numbers its chapters",
    (slug, study) => {
      const messages: Record<string, string> = messagesFor("en-US", slug)
      const slides = caseSlides(study, (key) => messages[key] ?? "")
      const starts = sectionStarts(slides.map((s) => s.chapter))
      expect(starts.map((i) => slides[i]?.chapter)).toEqual(study.chapters)
    }
  )
})

describe("isShort", () => {
  it("counts a wide character as two Latin letters", () => {
    expect(isShort("a".repeat(239))).toBe(true)
    expect(isShort("a".repeat(240))).toBe(false)
    expect(isShort("字".repeat(119))).toBe(true)
    expect(isShort("字".repeat(120))).toBe(false)
  })
})
