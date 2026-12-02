import { describe, expect, it } from "vitest"

import service from "../../../api/src/meiou/features/tracking/service.py?raw"
import beacon from "../tracking/beacon.ts?raw"

import { RETENTION_DAYS } from "./notice"

/** The notice in every language, as each message file holds it */
const files = import.meta.glob<Record<string, string | { text: string }>>(
  "../../i18n/messages/*.json",
  { eager: true, import: "default" }
)
const texts = Object.entries(files).map(([name, file]) => {
  const text = (key: string) => {
    const entry = file[key]
    return typeof entry === "string" ? entry : (entry?.text ?? "")
  }
  return [name, text] as const
})

describe("the privacy notice", () => {
  it("states the retention the API enforces", () => {
    const enforced = /^RETENTION = timedelta\(days=(\d+)\)$/m.exec(service)

    expect(Number(enforced?.[1])).toBe(RETENTION_DAYS)
    // Every language fills the number in from RETENTION_DAYS, so none can state another
    for (const [tag, text] of texts)
      expect(text("privacy.kept.p1"), tag).toContain("{days}")
  })

  it("names both signals the beacon honours", () => {
    expect(beacon).toContain("doNotTrack")
    expect(beacon).toContain("globalPrivacyControl")

    for (const [tag, text] of texts) {
      expect(text("privacy.no.p1"), tag).toContain("Do Not Track")
      expect(text("privacy.no.p1"), tag).toContain("Global Privacy Control")
    }
  })
})
