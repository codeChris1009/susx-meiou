/**
 * Each language's messages, read at build: the route loader picks one, so a prerendered page carries only its own
 * language. A translation file maps each key to `{ text, source, status }` (scripts/i18n.ts). A key it lacks falls
 * back to the source text, and scripts/i18n.test.ts fails before such a file ships.
 */
import type { Messages } from "./i18n"
import { SOURCE, type Locale } from "./locales"
import source from "./messages/en-US.json"
import type { Translation } from "./translation"

const files = import.meta.glob<Record<string, Translation>>(
  "./messages/*.json",
  { eager: true, import: "default" }
)

/**
 * A page's messages in `locale`. A case study's words (`case.<slug>.*`) go only to that case's page, so the home page
 * and each case carry no other case's text; pass the case's slug, or nothing for a page that shows none
 */
export function messagesFor(locale: Locale, study?: string): Messages {
  const file =
    locale === SOURCE ? null : (files[`./messages/${locale}.json`] ?? {})
  const own = study ? `case.${study}.` : null
  return Object.fromEntries(
    Object.entries(source)
      .filter(
        ([key]) =>
          !key.startsWith("case.") || (own !== null && key.startsWith(own))
      )
      .map(([key, text]) => [key, file ? (file[key]?.text ?? text) : text])
  ) as Messages
}
