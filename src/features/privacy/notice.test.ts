import { describe, expect, it } from "vitest"

import contact from "../../../api/src/meiou/features/contact/service.py?raw"
import router from "../../../api/src/meiou/features/tracking/router.py?raw"
import service from "../../../api/src/meiou/features/tracking/service.py?raw"
import notify from "../../../api/src/meiou/kernel/notify.py?raw"
import beacon from "../tracking/beacon.ts?raw"

import { MESSAGE_RETENTION_DAYS, RETENTION_DAYS } from "./notice"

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

  it("states how long the API keeps a message", () => {
    const enforced = /^RETENTION = timedelta\(days=(\d+)\)$/m.exec(contact)

    expect(Number(enforced?.[1])).toBe(MESSAGE_RETENTION_DAYS)
    for (const [tag, text] of texts) {
      expect(text("privacy.contact.p1"), tag).toContain("{messageDays}")
      expect(text("contact.note"), tag).toContain("{days}")
    }
  })

  it("names both signals the beacon honours", () => {
    expect(beacon).toContain("doNotTrack")
    expect(beacon).toContain("globalPrivacyControl")

    for (const [tag, text] of texts) {
      expect(text("privacy.no.p1"), tag).toContain("Do Not Track")
      expect(text("privacy.no.p1"), tag).toContain("Global Privacy Control")
    }
  })

  it("names the chat service the API sends its notices to", () => {
    expect(notify).toContain('WEBHOOKS = "https://discord.com/api/webhooks/"')

    for (const [tag, text] of texts)
      expect(text("privacy.who.p2"), tag).toContain("Discord")
  })

  it("keeps nothing in the browser but the theme and the answer it names", () => {
    // Everything that runs in the browser: the bundle's sources and the scripts public/ serves as they are
    const sources = import.meta.glob<string>(
      [
        "../../**/*.{ts,tsx}",
        "!../../**/*.test.{ts,tsx}",
        "../../../public/*.js",
      ],
      { eager: true, query: "?raw", import: "default" }
    )
    const uses = (api: RegExp) =>
      Object.entries(sources)
        .filter(([, code]) => api.test(code))
        .map(([path]) => path.replace(/^(\.\.\/)+/, ""))
        .sort()

    // Only two choices are stored: the theme, by the provider that sets it and the script that reads it before first
    // paint, and the answer to being recorded
    expect(uses(/\blocalStorage\b/)).toEqual([
      "components/theme-provider.tsx",
      "public/theme-init.js",
      "tracking/consent.ts",
    ])
    // and, in Alan's own tab alone, the admin mode's mark, set once meiou-admin confirms his session
    expect(uses(/\bsessionStorage\b/)).toEqual(["admin/flag.ts"])
    expect(uses(/\b(indexedDB|document\.cookie|caches\.open)\b/)).toEqual([])
  })

  it("says nothing is sent before a yes, by the button's own name", () => {
    expect(beacon).toContain('consent() === "yes"')

    for (const [tag, text] of texts) {
      expect(text("consent.agree"), tag).not.toBe("")
      expect(text("privacy.no.p1"), tag).toContain(text("consent.agree"))
    }
  })

  it("says who is asking, in the banner and in the notice", () => {
    for (const [tag, text] of texts) {
      expect(text("consent.text"), tag).toContain("Alan Su")
      expect(text("privacy.controller.p1"), tag).toContain("Alan Su")
    }
  })

  it("says nothing is recorded from the EEA, as the beacon and the API have it", () => {
    expect(beacon).toContain("recordable()")
    expect(router).toContain("if not recordable(edge.country):")

    for (const [tag, text] of texts)
      expect(text("privacy.no.p2"), tag).not.toBe("")
  })

  it("names the one thing the admin mode keeps in Alan's tab", () => {
    for (const [tag, text] of texts)
      expect(text("privacy.never.p3"), tag).toContain("sessionStorage")
  })
})
