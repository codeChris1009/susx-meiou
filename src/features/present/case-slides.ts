/**
 * A case study as slides (docs/cv-site-design.md §3): made from the same chapters and words as its page, so the two
 * never drift apart. A cover, then each chapter in its order: one slide per paragraph of its text, then the
 * architecture's diagram and one slide per decision. Each slide keeps its chapter, so number keys jump between
 * chapters as the page numbers them.
 */
import { type CaseStudy, type Chapter, paragraphs } from "../cases/case.ts"

/** Short text reads as a statement, set large; the rest as a paragraph. Measured in Latin letters' widths */
const SHORT = 240

/** Wide characters (CJK, full-width punctuation) take about two Latin letters' room */
const WIDE = /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/u

/** Whether a paragraph is short enough to set as a statement */
export const isShort = (text: string) =>
  [...text].reduce((room, char) => room + (WIDE.test(char) ? 2 : 1), 0) < SHORT

export type CaseSlide =
  | { kind: "cover"; chapter: null }
  | {
      kind: "text"
      chapter: Chapter
      text: string
      /** Which paragraph of the chapter's text, counted from one, of how many */
      part: number
      parts: number
      /** Set large, as a statement (isShort) */
      short: boolean
    }
  | { kind: "diagram"; chapter: "architecture" }
  | { kind: "decision"; chapter: "decisions"; n: number }

/** The slides of a case, reading its words through `read` (the page's messages) */
export function caseSlides(
  study: CaseStudy,
  read: (key: string) => string
): CaseSlide[] {
  const slides: CaseSlide[] = [{ kind: "cover", chapter: null }]
  for (const chapter of study.chapters) {
    const parts = paragraphs(read(`case.${study.slug}.${chapter}.body`))
    parts.forEach((text, i) =>
      slides.push({
        kind: "text",
        chapter,
        text,
        part: i + 1,
        parts: parts.length,
        short: isShort(text),
      })
    )
    if (chapter === "architecture")
      slides.push({ kind: "diagram", chapter: "architecture" })
    if (chapter === "decisions")
      for (let n = 1; n <= study.decisions; n++)
        slides.push({ kind: "decision", chapter: "decisions", n })
  }
  return slides
}
