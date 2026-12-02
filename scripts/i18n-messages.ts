/** Translation files and their bookkeeping (docs/cv-site-design.md §11), shared by `pnpm i18n` and its test */
import { createHash } from "node:crypto"

import type { Translation } from "../src/i18n/translation.ts"

export type Source = Readonly<Record<string, string>>
/** A translation file as written: a stamped entry, or a bare string a translator has just added or changed */
export type Draft = Readonly<Record<string, Translation | string>>

/** The first 8 hex digits of the SHA-256 of a source text: what a translation records it was made from */
export const sourceHash = (text: string) =>
  createHash("sha256").update(text).digest("hex").slice(0, 8)

/** `{name}` placeholders in a message, sorted, so a translation can be held to its source's */
export const placeholders = (text: string) =>
  [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

/**
 * Stamps a translation file against its source: a bare string becomes a machine translation of the current source
 * text, a stamped entry is kept as it is, and keys the source no longer has are dropped. Keys follow the source's order.
 */
export function stamp(
  source: Source,
  draft: Draft
): Record<string, Translation> {
  const out: Record<string, Translation> = {}
  for (const [key, text] of Object.entries(source)) {
    const entry = draft[key]
    if (entry === undefined) continue
    out[key] =
      typeof entry === "string"
        ? { text: entry, source: sourceHash(text), status: "machine" }
        : entry
  }
  return out
}
