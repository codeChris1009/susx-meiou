/** The content the page asks of its messages; scripts/i18n.test.ts holds the files to their source */
import { describe, expect, it } from "vitest"

import { HANG } from "@/features/gallery/pieces"
import { curation } from "@/features/projects/curation"

import source from "./messages/en-US.json"
import type { Translation } from "./translation"

const files = import.meta.glob<Record<string, string | Translation>>(
  "./messages/*.json",
  {
    eager: true,
    import: "default",
  }
)
const text = (entry: string | Translation | undefined) =>
  typeof entry === "string" ? entry : entry?.text

describe("messages", () => {
  it("describe every curated project and every piece in the source language", () => {
    for (const repo of [...curation.order, ...curation.practice])
      expect(source, repo).toHaveProperty([`project.${repo}`])
    for (const { id } of HANG)
      expect(source, id).toHaveProperty([`piece.${id}`])
  })

  it("tell how every project with a stack is built, and no other", () => {
    const stacked = Object.entries(curation.overrides)
      .filter(([, choice]) => "stack" in choice)
      .map(([repo]) => repo)
    const told = Object.keys(source).flatMap(
      (key) => /^project\.(.+)\.tech$/.exec(key)?.[1] ?? []
    )
    expect(told.sort()).toEqual(stacked.sort())
  })

  it("label every piece without punctuation, in every language", () => {
    for (const [name, file] of Object.entries(files))
      for (const { id } of HANG)
        expect(text(file[`piece.${id}`]), `${name} ${id}`).not.toMatch(/\p{P}/u)
  })
})
