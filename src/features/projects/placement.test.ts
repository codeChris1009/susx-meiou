import { describe, expect, it } from "vitest"

import { placementsOf, practiceWith } from "./placement"

describe("practiceWith", () => {
  it("moves projects in and out of practice, and leaves the rest as built", () => {
    expect(
      practiceWith(["todo", "books"], { todo: "work", fovea: "practice" })
    ).toEqual(["books", "fovea"])
  })

  it("is the built list when nothing was chosen", () => {
    expect(practiceWith(["todo"], {})).toEqual(["todo"])
  })
})

describe("placementsOf", () => {
  it("keeps the choices it knows", () => {
    expect(
      placementsOf({ placements: { a: "work", b: "practice", c: "gallery" } })
    ).toEqual({ a: "work", b: "practice" })
  })

  it.each([null, "nope", {}, { placements: null }, { placements: 3 }])(
    "answers null for %j",
    (body) => {
      expect(placementsOf(body)).toBeNull()
    }
  )
})
