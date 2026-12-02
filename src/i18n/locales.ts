/**
 * The site's languages, in menu order (docs/cv-site-design.md §11). en-US is the one source language, at `/`; every
 * other language translates it and lives under its tag, `/zh-TW`. Kept free of imports: react-router.config.ts reads it
 * to list the pages to prerender.
 */
export const LOCALES = [
  { tag: "en-US", name: "English", live: true, machine: false },
  { tag: "en-GB", name: "English (UK)", live: true, machine: false },
  { tag: "zh-TW", name: "繁體中文", live: true, machine: false },
  { tag: "ja", name: "日本語", live: false, machine: true },
  { tag: "fr", name: "Français", live: true, machine: true },
  { tag: "it", name: "Italiano", live: true, machine: true },
  { tag: "es", name: "Español", live: true, machine: true },
  { tag: "nl", name: "Nederlands", live: true, machine: true },
  { tag: "de", name: "Deutsch", live: true, machine: true },
] as const

export type Locale = (typeof LOCALES)[number]["tag"]

export const SOURCE: Locale = "en-US"

/** Languages with a page of their own; a language that is not live is translated but not published */
export const LIVE = LOCALES.filter((l) => l.live)

export const isLiveLocale = (tag: string | undefined): tag is Locale =>
  LIVE.some((l) => l.tag === tag)

export const localeOf = (tag: Locale) => LOCALES.find((l) => l.tag === tag)!

/** A tag's language without its region, lowercase: fr-CA and fr both read fr */
export const primaryLanguage = (tag: string) => tag.split("-")[0]!.toLowerCase()

/**
 * The page's address: the source language at the root, every other one under its tag. With a trailing slash, because
 * the page is the file <tag>/index.html and Cloudflare redirects `/<tag>` to `/<tag>/` (assets html_handling
 * auto-trailing-slash), so canonical and hreflang name the address that answers
 */
export const pathOf = (tag: Locale) => (tag === SOURCE ? "/" : `/${tag}/`)

/**
 * The `lang` the document declares. Traditional Chinese is zh-Hant-TW, not zh-TW: the browser picks glyphs for shared
 * Han code points by script, so this keeps them Traditional.
 */
export const htmlLang = (tag: Locale) => (tag === "zh-TW" ? "zh-Hant-TW" : tag)

/**
 * The language of the uppercase labels (Works, Enter, View). The Chinese page keeps them in English, as the site was
 * first set: English labels over Chinese text; every other page sets them in its own language.
 */
export const labelLang = (tag: Locale) => (tag === "zh-TW" ? "en" : undefined)
