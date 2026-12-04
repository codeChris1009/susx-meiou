/** public/theme-init.js raises the entry loader before the first paint; this holds it to whom it raises it for */
import { describe, expect, it } from "vitest"

import script from "../../../public/theme-init.js?raw"

const ORIGIN = "https://susx-meiou.susx.workers.dev"

/** Runs the script against a stub document and reports whether it raised the loader (<html data-intro>) */
function raisesFor(referrer: string, pathname = "/"): boolean {
  const html = { classList: new Set<string>(), dataset: {} }
  const run = new Function(
    "document",
    "location",
    "localStorage",
    "matchMedia",
    script
  ) as (...args: unknown[]) => void
  run(
    { documentElement: html, referrer },
    { origin: ORIGIN, pathname },
    { getItem: () => null },
    () => ({ matches: false })
  )
  return "intro" in html.dataset
}

describe("the entry loader", () => {
  it("rises for a visitor arriving from elsewhere", () => {
    expect(raisesFor("")).toBe(true)
    expect(raisesFor("https://www.linkedin.com/")).toBe(true)
  })

  it("stays down for a visitor coming from another page of this site", () => {
    expect(raisesFor(`${ORIGIN}/`)).toBe(false)
    expect(raisesFor(`${ORIGIN}/fr/#works`)).toBe(false)
  })

  it("stays down on a case study, opened from a shared link to be read", () => {
    expect(raisesFor("", "/work/susx-meiou/")).toBe(false)
    expect(raisesFor("https://www.linkedin.com/", "/zh-TW/work/fovea/")).toBe(
      false
    )
  })

  it("rises for a host that only begins with this site's name", () => {
    expect(raisesFor(`${ORIGIN}.example.com/`)).toBe(true)
    expect(raisesFor(`${ORIGIN}:8443/`)).toBe(true)
  })
})
