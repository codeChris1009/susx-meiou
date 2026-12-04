import { describe, expect, it } from "vitest"

import data from "@/data/projects.json"
import source from "@/i18n/messages/en-US.json"
import { messagesFor } from "@/i18n/messages"
import { LIVE } from "@/i18n/locales"

import { CHAPTERS, REQUIRED, casePath, keysOf } from "./case"
import { CASES } from "./cases"

const synced = new Map(data.projects.map((p) => [p.repo, p]))

describe("each case study", () => {
  it.each(CASES.map((c) => [c.slug, c] as const))(
    "%s has the required chapters, in the fixed order",
    (_, study) => {
      for (const chapter of REQUIRED) expect(study.chapters).toContain(chapter)
      const order = study.chapters.map((c) => CHAPTERS.indexOf(c))
      expect(order).toEqual([...order].sort((a, b) => a - b))
      expect(new Set(study.chapters).size).toBe(study.chapters.length)
    }
  )

  it.each(CASES.map((c) => [c.slug, c] as const))(
    "%s has every word it needs in the source language",
    (_, study) => {
      const missing = keysOf(study).filter((key) => !(key in source))
      expect(missing).toEqual([])
    }
  )

  it.each(CASES.map((c) => [c.slug, c] as const))(
    "%s covers projects on the page, and links no private source",
    (_, study) => {
      for (const repo of study.repos) {
        const project = synced.get(repo)
        expect(project, repo).toBeDefined()
        if (project?.sourceUrl === null) expect(study.sourceUrl).toBeNull()
      }
    }
  )

  it("has a slug of its own", () => {
    const slugs = CASES.map((c) => c.slug)
    expect(new Set(slugs).size).toBe(slugs.length)
  })
})

describe("case study messages", () => {
  it("are all used by some case: a case's words go when the case does", () => {
    const used = new Set(CASES.flatMap(keysOf))
    const stray = Object.keys(source).filter(
      (key) => key.startsWith("case.") && !used.has(key)
    )
    expect(stray).toEqual([])
  })

  it("reach only their own case's page", () => {
    const [study] = CASES
    for (const { tag } of LIVE) {
      const home = Object.keys(messagesFor(tag))
      expect(home.filter((key) => key.startsWith("case."))).toEqual([])
      const page = Object.keys(messagesFor(tag, study!.slug))
      expect(page.filter((key) => key.startsWith("case.")).sort()).toEqual(
        keysOf(study!).sort()
      )
    }
  })
})

describe("a case's address", () => {
  it("sits under its language's page, the source language at the root", () => {
    expect(casePath("en-US", "fovea")).toBe("/work/fovea/")
    expect(casePath("zh-TW", "fovea")).toBe("/zh-TW/work/fovea/")
  })
})
