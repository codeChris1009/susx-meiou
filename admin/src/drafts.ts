/**
 * Drafts of the site's text (docs/cv-site-design.md §7): what Alan changes in the admin mode, held to the published
 * text it replaces before D1 keeps it. The published text is the message files in src/i18n/messages, bundled into
 * the Worker from the commit CI deploys, so it moves with every deploy of main
 */
import { isLiveLocale, type Locale } from "../../src/i18n/locales"
import de from "../../src/i18n/messages/de.json"
import enGB from "../../src/i18n/messages/en-GB.json"
import source from "../../src/i18n/messages/en-US.json"
import es from "../../src/i18n/messages/es.json"
import fr from "../../src/i18n/messages/fr.json"
import it from "../../src/i18n/messages/it.json"
import ja from "../../src/i18n/messages/ja.json"
import nl from "../../src/i18n/messages/nl.json"
import zhTW from "../../src/i18n/messages/zh-TW.json"
import { flawOf, type Flaw } from "../../src/i18n/text"
import { sha256 } from "./hash"
import { draftRows, writeDraft, type Database } from "./store"

/** A translation file as far as drafts need it: each message's text */
type Translated = Readonly<Record<string, { readonly text: string }>>

/** Every language's file but the source's, en-US, whose messages are the plain strings in `source` */
const TRANSLATIONS = {
  "en-GB": enGB,
  "zh-TW": zhTW,
  ja,
  fr,
  it,
  es,
  nl,
  de,
} satisfies Record<Exclude<Locale, "en-US">, Translated>

const translations: Partial<Record<Locale, Translated>> = TRANSLATIONS

/**
 * What the site publishes for `key` in `locale`; null for a message it does not have or a language it does not
 * publish
 */
export function publishedText(key: string, locale: string): string | null {
  if (!isLiveLocale(locale) || !Object.hasOwn(source, key)) return null
  const file = translations[locale]
  return file && Object.hasOwn(file, key)
    ? file[key].text
    : source[key as keyof typeof source]
}

/** The first 8 hex digits of a text's SHA-256, as a translation records its source (scripts/i18n-messages.ts) */
const baseOf = async (text: string) => (await sha256(text)).slice(0, 8)

/** A draft as the admin mode reads it */
export interface Draft {
  readonly key: string
  readonly locale: string
  readonly text: string
  readonly saved_at: string
  /** What the site publishes in its place now; null if the site no longer has the message */
  readonly published: string | null
  /** Whether that has changed since the draft began: the publish stops on it rather than overwrite the change */
  readonly stale: boolean
}

/** Every draft, the latest saved first, beside the text it replaces */
export async function drafts(db: Database): Promise<Draft[]> {
  return Promise.all(
    (await draftRows(db)).map(async ({ base, ...row }) => {
      const published = publishedText(row.key, row.locale)
      const stale = published === null || (await baseOf(published)) !== base
      return { ...row, published, stale }
    })
  )
}

/** A change Alan asks for: which message, in which language, and the text it should read */
export interface Change {
  readonly key: string
  readonly locale: string
  readonly text: string
}

/** Why a change is refused: a language the site does not publish, a message it does not have, or a flaw in the text */
export type Refusal = "locale" | "key" | Flaw

/**
 * Saves a change as a draft, recorded with the sign-in that holds `token`; null once saved, or why it was refused. The
 * published text put back drops the draft, as nothing is left to publish
 */
export async function saveDraft(
  db: Database,
  { key, locale, text }: Change,
  token: string,
  at: Date
): Promise<Refusal | null> {
  if (!isLiveLocale(locale)) return "locale"
  const published = publishedText(key, locale)
  if (published === null) return "key"
  const flaw = flawOf(text, published)
  if (flaw) return flaw
  await writeDraft(
    db,
    {
      key,
      locale,
      text: text === published ? null : text,
      base: await baseOf(published),
    },
    token,
    at
  )
  return null
}
