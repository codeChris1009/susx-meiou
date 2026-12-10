import { describe, expect, it } from "vitest"

import { isStale, orphaned, targetsFor } from "./pictures"

const BEFORE = "2026-01-01T00:00:00Z"
const TAKEN_AT = "2026-02-01T00:00:00.000Z"
const AFTER = "2026-03-01T00:00:00Z"

const pages = [
  { repo: "same", url: "u", pushedAt: BEFORE },
  { repo: "changed", url: "u", pushedAt: AFTER },
  { repo: "new", url: "u", pushedAt: BEFORE },
  { repo: "self", url: "u" },
]
const taken = {
  same: TAKEN_AT,
  changed: TAKEN_AT,
  self: TAKEN_AT,
  gone: TAKEN_AT,
}
const repos = (args: string[]) =>
  targetsFor(pages, taken, args).map((page) => page.repo)

describe("targetsFor", () => {
  it("takes only the missing ones with no argument", () => {
    expect(repos([])).toEqual(["new"])
  })

  it("takes the missing and the since-pushed with --stale", () => {
    expect(repos(["--stale"])).toEqual(["changed", "new"])
  })

  it("takes every one with --all", () => {
    expect(repos(["--all"])).toEqual(["same", "changed", "new", "self"])
  })

  it("takes the named ones, picture or not", () => {
    expect(repos(["same", "self"])).toEqual(["same", "self"])
  })

  it("refuses a name no live site has", () => {
    expect(() => repos(["same", "nope"])).toThrow("nope")
  })
})

describe("isStale", () => {
  it("keeps a picture of a page that has no push to compare with", () => {
    expect(isStale({ repo: "self" }, taken)).toBe(false)
  })
})

describe("orphaned", () => {
  it("names the pictures of repositories the list no longer has", () => {
    expect(orphaned(taken, ["same", "changed", "new", "self"])).toEqual([
      "gone",
    ])
  })
})
