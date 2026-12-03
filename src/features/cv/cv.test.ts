import { describe, expect, it } from "vitest"

import { beforeSoftware, education, experience, yearsOf } from "./cv"

describe("the CV", () => {
  it("prints a period as a span, a single year, or a span to now", () => {
    expect(yearsOf({ from: 2022, to: 2023 }, "now")).toBe("2022–2023")
    expect(yearsOf({ from: 2021, to: 2021 }, "now")).toBe("2021")
    expect(yearsOf({ from: 2023 }, "至今")).toBe("2023–至今")
  })

  it("lists every timeline newest first, each period in order", () => {
    for (const list of [experience, education, [beforeSoftware]]) {
      const starts = list.map((e) => e.period.from)
      expect(starts).toEqual([...starts].sort((a, b) => b - a))
      for (const { period } of list)
        expect(period.to ?? Infinity).toBeGreaterThanOrEqual(period.from)
    }
  })
})
