import { describe, expect, it } from "vitest"

import { cn } from "./utils"

describe("cn", () => {
  it("keeps a theme text size beside a text colour", () => {
    expect(cn("text-eyebrow", "text-background")).toBe(
      "text-eyebrow text-background"
    )
  })

  it("still lets a later size, tracking or shadow win", () => {
    expect(cn("text-label", "text-sm")).toBe("text-sm")
    expect(cn("tracking-20", "tracking-24")).toBe("tracking-24")
    expect(cn("shadow-outline", "hover:shadow-outline-metal")).toBe(
      "shadow-outline hover:shadow-outline-metal"
    )
    expect(cn("shadow-frame", "shadow-outline")).toBe("shadow-outline")
  })
})
