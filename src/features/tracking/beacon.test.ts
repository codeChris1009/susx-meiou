import { describe, expect, it } from "vitest"

import { linkCode, optedOut, withoutCode } from "./beacon"

describe("linkCode", () => {
  it("reads a link code from the query string", () => {
    expect(linkCode("?r=k3f9x2")).toBe("k3f9x2")
    expect(linkCode("?lang=ja&r=k3f9x2")).toBe("k3f9x2")
  })

  it("ignores anything that is not a code", () => {
    expect(linkCode("")).toBeNull()
    expect(linkCode("?r=K3F9X2")).toBeNull()
    expect(linkCode("?r=abc")).toBeNull()
    expect(linkCode("?r=<script>")).toBeNull()
  })
})

describe("withoutCode", () => {
  it("drops only the code from the address", () => {
    expect(withoutCode("https://x.dev/work?r=k3f9x2&lang=ja#films")).toBe(
      "/work?lang=ja#films"
    )
    expect(withoutCode("https://x.dev/?r=k3f9x2")).toBe("/")
  })
})

describe("optedOut", () => {
  it("honours Do Not Track and Global Privacy Control", () => {
    expect(optedOut({ doNotTrack: "1" } as Navigator)).toBe(true)
    expect(
      optedOut({ doNotTrack: null, globalPrivacyControl: true } as Navigator & {
        globalPrivacyControl: boolean
      })
    ).toBe(true)
    expect(optedOut({ doNotTrack: "0" } as Navigator)).toBe(false)
  })
})
