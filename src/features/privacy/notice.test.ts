import { describe, expect, it } from "vitest"

import service from "../../../api/src/meiou/features/tracking/service.py?raw"
import beacon from "../tracking/beacon.ts?raw"

import { RETENTION_DAYS, notice } from "./notice"

describe("the privacy notice", () => {
  it("states the retention the API enforces", () => {
    const enforced = /^RETENTION = timedelta\(days=(\d+)\)$/m.exec(service)

    expect(Number(enforced?.[1])).toBe(RETENTION_DAYS)
    expect(JSON.stringify(notice)).toContain(`${RETENTION_DAYS} days`)
  })

  it("names both signals the beacon honours", () => {
    expect(beacon).toContain("doNotTrack")
    expect(beacon).toContain("globalPrivacyControl")

    const text = JSON.stringify(notice)
    expect(text).toContain("Do Not Track")
    expect(text).toContain("Global Privacy Control")
  })
})
