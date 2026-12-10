/**
 * What a message's text must be to ship (docs/cv-site-design.md §7 and §11): the admin Worker holds every draft to it,
 * the admin mode says why before saving, and scripts/i18n.test.ts holds translations to their source's placeholders.
 * Free of imports, so the Worker and scripts/ can read it too
 */

/** `{name}` placeholders in a message, sorted, so a text can be held to the one it replaces or translates */
export const placeholders = (text: string) =>
  [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

/**
 * The text a language shows for `key`: its translation's, or else the source's, as the source language itself does.
 * Null if the site has no such message. A draft replaces this text, and its `base` is this text's hash
 */
export function shownText(
  key: string,
  source: Readonly<Record<string, string>>,
  translation?: Readonly<Record<string, { readonly text: string }>>
): string | null {
  if (!Object.hasOwn(source, key)) return null
  return translation && Object.hasOwn(translation, key)
    ? translation[key].text
    : source[key]
}

/** The longest draft, in characters: about three times the longest message today (1,234, a case chapter in French) */
export const TEXT_LENGTH = 4000

/**
 * Why a draft cannot replace a message's published text:
 * - `empty`: nothing but white space
 * - `length`: over `TEXT_LENGTH` characters
 * - `spaces`: white space at either end, which no message has and no reader would see
 * - `control`: a control character, a bidirectional control, or a line or paragraph separator; a line feed is allowed
 * - `period`: U+3002, which the repository's files do not use: Chinese and Japanese sentences join with ：；、
 * - `newline`: a line break in a message of one line, which its place on the page would not expect
 * - `placeholders`: not the same `{name}` placeholders as the published text
 */
export type Flaw =
  | "empty"
  | "length"
  | "spaces"
  | "control"
  | "period"
  | "newline"
  | "placeholders"

/** Every character `control` refuses: the line feed is how a message breaks into paragraphs, so it passes */
const CONTROL = /(?!\n)[\p{Cc}\p{Bidi_Control}\u{2028}\u{2029}]/u

/** The ideographic full stop, written as an escape so this file holds none */
const PERIOD = "\u{3002}"

/** The first flaw that keeps `text` from replacing `published`, in the order above; null when it may */
export function flawOf(text: string, published: string): Flaw | null {
  if (text.trim() === "") return "empty"
  if (Array.from(text).length > TEXT_LENGTH) return "length"
  if (text !== text.trim()) return "spaces"
  if (CONTROL.test(text)) return "control"
  if (text.includes(PERIOD)) return "period"
  if (text.includes("\n") && !published.includes("\n")) return "newline"
  const kept = placeholders(published)
  const used = placeholders(text)
  if (used.length !== kept.length || used.some((name, i) => name !== kept[i])) {
    return "placeholders"
  }
  return null
}
