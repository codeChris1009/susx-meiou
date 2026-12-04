/**
 * A case study (docs/cv-site-design.md §2, §12): the third layer, for a Tech Lead. Its structure lives here, typed; its
 * words live in the messages as `case.<slug>.*`, so every language translates them the way it translates the rest of
 * the site, and the web page and the slides (Present mode) read the one text.
 *
 * Plain data and relative imports only: react-router.config.ts reads the slugs to list the pages to prerender.
 */
import { SOURCE, pathOf, type Locale } from "../../i18n/locales.ts"

/** Every chapter a case may have, in the order a page shows them and number keys jump between them in Present mode */
export const CHAPTERS = [
  "overview",
  "problem",
  "constraints",
  "architecture",
  "decisions",
  "hard-parts",
  "results",
  "next",
] as const

export type Chapter = (typeof CHAPTERS)[number]

/** Chapters every case has; the rest appear only when there is something true to say */
export const REQUIRED: readonly Chapter[] = [
  "overview",
  "architecture",
  "decisions",
  "results",
]

/** One lane of the architecture diagram: components a request passes through, left to right */
export interface Lane {
  /** A message key under the case, `case.<slug>.lane.<id>`, naming what the lane does */
  id: string
  /** Proper names (products, frameworks), the same in every language */
  nodes: readonly string[]
}

export interface CaseStudy {
  /** The address segment, `/work/<slug>` */
  slug: string
  /** Product name, the same in every language */
  title: string
  /** Repositories on the page whose cards open this case */
  repos: readonly string[]
  /** The live site */
  url: string
  /** Source link, only for a public repository: a private one stays unlinked */
  sourceUrl: string | null
  /** Main tools, proper names */
  stack: readonly string[]
  /** The chapters this case has, in CHAPTERS order; each has `case.<slug>.<chapter>.body` and `.notes` */
  chapters: readonly Chapter[]
  /** How many decisions it records; each has `.chose`, `.gaveUp` and `.why` under `case.<slug>.decisions.<n>` */
  decisions: number
  architecture: readonly Lane[]
}

/** A message's paragraphs: blank lines in the text separate them. The page sets each as a paragraph, a deck as a slide */
export const paragraphs = (text: string) => text.split(/\n{2,}/)

/** Where a case lives in a language: under the language's page, `/zh-TW/work/<slug>/` */
export const casePath = (tag: Locale, slug: string) =>
  tag === SOURCE ? `/work/${slug}/` : `${pathOf(tag)}work/${slug}/`

/** The message keys a case needs, for its page to carry and for the tests to find in every language */
export function keysOf(study: CaseStudy): string[] {
  const base = `case.${study.slug}`
  return [
    `${base}.lede`,
    ...study.chapters.flatMap((c) => [
      `${base}.${c}.body`,
      `${base}.${c}.notes`,
    ]),
    ...Array.from({ length: study.decisions }, (_, i) =>
      ["chose", "gaveUp", "why"].map(
        (part) => `${base}.decisions.${i + 1}.${part}`
      )
    ).flat(),
    ...study.architecture.map((lane) => `${base}.lane.${lane.id}`),
  ]
}
