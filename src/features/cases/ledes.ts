import { type MessageKey } from "@/i18n/i18n"
import { messagesFor } from "@/i18n/messages"
import type { Locale } from "@/i18n/locales"

import { CASES } from "./cases"

/**
 * The home page's words in a language, plus each case's one-line lede: for the pages that list the case studies
 * (the overview talk, the CV) and carry none of their chapters
 */
export function withCaseLedes(locale: Locale) {
  const ledes = Object.fromEntries(
    CASES.map((study) => {
      const key = `case.${study.slug}.lede` as MessageKey
      return [key, messagesFor(locale, study.slug)[key]]
    })
  )
  return { ...messagesFor(locale), ...ledes }
}
