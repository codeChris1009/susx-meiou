/** Holds every translation to its source (docs/cv-site-design.md §11): complete, current, and the same placeholders */
import { readFileSync } from "node:fs"

import { describe, expect, it } from "vitest"

import { LOCALES, SOURCE } from "../src/i18n/locales.ts"
import type { Translation } from "../src/i18n/translation.ts"
import { placeholders, sourceHash } from "./i18n-messages.ts"

const read = (tag: string): unknown =>
  JSON.parse(
    readFileSync(
      new URL(`../src/i18n/messages/${tag}.json`, import.meta.url),
      "utf8"
    )
  )
const source = read(SOURCE) as Record<string, string>
const translations = LOCALES.filter((l) => l.tag !== SOURCE).map(
  (l) => [l.tag, read(l.tag) as Record<string, Translation>] as const
)

describe("messages", () => {
  it.each(translations)(
    "translates every source key into %s, and nothing else",
    (_, file) => {
      expect(Object.keys(file)).toEqual(Object.keys(source))
    }
  )

  it.each(translations)(
    "keeps %s current: each entry records the source text it was made from (run pnpm i18n)",
    (_, file) => {
      for (const [key, text] of Object.entries(source)) {
        expect(file[key], key).toMatchObject({ source: sourceHash(text) })
        expect(["machine", "reviewed"], key).toContain(file[key]?.status)
      }
    }
  )

  it.each(translations)("keeps the source's placeholders in %s", (_, file) => {
    for (const [key, text] of Object.entries(source))
      expect(placeholders(file[key]?.text ?? ""), key).toEqual(
        placeholders(text)
      )
  })
})
