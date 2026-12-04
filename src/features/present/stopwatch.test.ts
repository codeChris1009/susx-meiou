import { describe, expect, it } from "vitest"

import { clock, elapsed, paused, reset, resumed, started } from "./stopwatch"

describe("stopwatch", () => {
  it("counts from when it started", () => {
    expect(elapsed(started(1_000), 4_500)).toBe(3_500)
  })

  it("holds still while paused and goes on from there when resumed", () => {
    const hold = paused(started(0), 2_000)
    expect(elapsed(hold, 9_000)).toBe(2_000)
    expect(elapsed(resumed(hold, 9_000), 10_000)).toBe(3_000)
  })

  it("resumes a running watch as it is", () => {
    const watch = started(0)
    expect(resumed(watch, 5_000)).toBe(watch)
  })

  it("resets to zero, running or paused as it was", () => {
    expect(elapsed(reset(started(0), 5_000), 6_000)).toBe(1_000)
    expect(elapsed(reset(paused(started(0), 5_000), 6_000), 9_000)).toBe(0)
  })
})

describe("clock", () => {
  it("prints minutes and seconds, and hours past the first", () => {
    expect(clock(0)).toBe("00:00")
    expect(clock(754_999)).toBe("12:34")
    expect(clock(3_723_000)).toBe("1:02:03")
  })
})
