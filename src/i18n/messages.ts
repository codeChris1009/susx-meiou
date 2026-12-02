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

export function messagesFor(locale: Locale): Messages {
  if (locale === SOURCE) return source
  const file = files[`./messages/${locale}.json`] ?? {}
  return Object.fromEntries(
    Object.entries(source).map(([key, text]) => [key, file[key]?.text ?? text])
  ) as Messages
}
