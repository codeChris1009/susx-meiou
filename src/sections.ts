/**
 * The page's sections: one place for every anchor id, so a link and the element it points at cannot drift apart. The
 * header's nav and the footer's index both read NAV.
 */
import type { MessageKey } from "@/i18n/i18n"

export const SECTION = {
  hero: "top",
  gallery: "gallery",
  works: "works",
  practice: "practice",
  /** The privacy notice in the footer, which a link here opens */
  privacy: "privacy",
} as const

export type SectionId = (typeof SECTION)[keyof typeof SECTION]

export const NAV: readonly { id: SectionId; label: MessageKey }[] = [
  { id: SECTION.gallery, label: "nav.gallery" },
  { id: SECTION.works, label: "nav.works" },
  { id: SECTION.practice, label: "nav.practice" },
]

export const href = (id: SectionId) => `#${id}`
