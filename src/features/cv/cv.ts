/**
 * The CV the hero carries (docs/cv-site-design.md §10). The first layer is one line of facts, always shown; each fact
 * opens a card with the second layer. This file holds the facts and their order; the words are messages (cv.* in
 * src/i18n/messages), so every language says the same. Employers stay anonymous (§5).
 */
import type { MessageKey } from "@/i18n/i18n"

/** Whole years of professional software work, as the first layer states it */
export const YEARS = 3

/** Calendar years; no end means it is still going */
export interface Period {
  from: number
  to?: number
}

export interface Entry {
  period: Period
  text: MessageKey
}

/** Newest first */
export const experience: readonly Entry[] = [
  { period: { from: 2024, to: 2025 }, text: "cv.job.trading" },
  { period: { from: 2023, to: 2024 }, text: "cv.job.crm" },
  { period: { from: 2022, to: 2023 }, text: "cv.job.cards" },
]

export const education: readonly Entry[] = [
  { period: { from: 2023 }, text: "cv.edu.university" },
  { period: { from: 2021, to: 2021 }, text: "cv.edu.bootcamp" },
]

export const beforeSoftware: Entry = {
  period: { from: 2007, to: 2013 },
  text: "cv.before.text",
}

/** The skills the first layer names, each with where it was used; names are product names, the same in every language */
export const skills = [
  { id: "dotnet", name: ".NET", where: "cv.skill.dotnet" },
  { id: "typescript", name: "TypeScript", where: "cv.skill.typescript" },
  { id: "react", name: "React", where: "cv.skill.react" },
  { id: "python", name: "Python", where: "cv.skill.python" },
] as const satisfies readonly { id: string; name: string; where: MessageKey }[]

/** A period as the cards print it: 2022–2023, 2021, or 2023–now in the page's word for now */
export const yearsOf = ({ from, to }: Period, now: string) =>
  to === undefined
    ? `${from}–${now}`
    : from === to
      ? `${from}`
      : `${from}–${to}`
