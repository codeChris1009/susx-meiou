import { describe, expect, it } from "vitest"
import { garbled } from "../test/garbled"
import { edgeOf, readable } from "./edge"

/** U+4E00 to U+4E3F: E4 B8 followed by each continuation byte, 0x80 to 0xBF */
const CJK = Array.from({ length: 0x40 }, (_, offset) =>
  String.fromCodePoint(0x4e00 + offset)
)

describe("readable", () => {
  it("reads a garbled name back", () => {
    expect(readable(garbled("中文"))).toBe("中文")
  })

  it.each(CJK.filter((char) => !garbled(char).includes(" ")))(
    "reads back %s, whose bytes Windows-1252 all has characters for",
    (char) => {
      expect(readable(garbled(char))).toBe(char)
    }
  )

  it("keeps what comes before a part that lost bytes", () => {
    // 址 is E5 9D 80 and 台 is E5 8F B0: Windows-1252 has no character for 0x9D or 0x8F
    const name = `Example Telecom Co., Ltd., ${garbled("中文地址:台北市")}`
    expect(readable(name)).toBe("Example Telecom Co., Ltd.")
  })

  it("keeps a byte order mark, as meiou-api does", () => {
    expect(readable(garbled("\ufeff中文"))).toBe("\ufeff中文")
  })

  it("shows what was lost when nothing comes before it", () => {
    expect(readable(garbled("地址"))).toBe("地� �")
  })

  it.each([
    "Google LLC",
    "Société Générale",
    "Telefónica de España",
    "Ünitel GmbH",
    "中華電信",
    "Café  Bar",
    "",
  ])("leaves %j alone", (name) => {
    expect(readable(name)).toBe(name)
  })
})

describe("edgeOf", () => {
  it("keeps the organization readable and the country as it is", () => {
    const cf = {
      asOrganization: `Example Telecom Co., Ltd., ${garbled("中文地址:台北市")}`,
      country: "TW",
    }
    expect(edgeOf(cf)).toEqual({
      asOrganization: "Example Telecom Co., Ltd.",
      country: "TW",
    })
  })

  it("takes a request without a cf object", () => {
    expect(edgeOf(undefined)).toEqual({})
  })
})
