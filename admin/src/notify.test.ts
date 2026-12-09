import { describe, expect, it } from "vitest"
import { loginNotice, plain } from "./notify"

describe("plain", () => {
  it("keeps a value to one line with its markdown escaped", () => {
    expect(plain(" **Acme**\n [x](https://e.vil) @everyone # next ")).toBe(
      String.raw`\*\*Acme\*\* \[x\]\(https\://e.vil\) \@everyone # next`
    )
  })

  it("cuts a value to 100 characters without splitting one", () => {
    expect(plain("𝒜".repeat(150))).toBe(`${"𝒜".repeat(99)}…`)
    expect(plain("𝒜".repeat(100))).toBe("𝒜".repeat(100))
  })
})

describe("loginNotice", () => {
  it("names the network and the country when the edge knows them", () => {
    expect(
      loginNotice({ asOrganization: "Chunghwa Telecom", country: "TW" })
    ).toBe("後台登入 · Chunghwa Telecom · TW")
    expect(loginNotice({})).toBe("後台登入 · 未知網路")
    expect(loginNotice({ country: "Taiwan" })).toBe("後台登入 · 未知網路")
  })
})
