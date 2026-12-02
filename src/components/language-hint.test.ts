import { describe, expect, it } from "vitest"

import { preferredLocale } from "./language-hint"

describe("preferredLocale", () => {
  it("takes the first published language, by exact tag before language alone", () => {
    expect(preferredLocale(["zh-TW", "en"])).toBe("zh-TW")
    expect(preferredLocale(["en-GB"])).toBe("en-GB")
    expect(preferredLocale(["fr-CA", "en"])).toBe("fr")
    expect(preferredLocale(["zh-Hant-HK"])).toBe("zh-TW")
  })

  it("skips languages that are not published, Japanese among them for now", () => {
    expect(preferredLocale(["ja", "de-AT"])).toBe("de")
    expect(preferredLocale(["ko", "pt-BR"])).toBeUndefined()
  })
})
