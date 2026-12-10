import { describe, expect, it } from "vitest"

import { follow } from "./edit-mode"

describe("follow", () => {
  it("moves a text Alan has not changed to the saved text, as when the drafts panel puts the draft back", () => {
    expect(
      follow("Building web products. (test)", {
        from: "Building web products. (test)",
        to: "Building web products.",
      })
    ).toBe("Building web products.")
  })

  it("keeps what Alan typed since", () => {
    expect(follow("Typed since", { from: "Draft", to: "Published" })).toBe(
      "Typed since"
    )
  })

  it("keeps the text the editor itself just saved", () => {
    expect(follow("New draft", { from: "Published", to: "New draft" })).toBe(
      "New draft"
    )
  })

  it("counts white space at the ends as unchanged, as saving trims it", () => {
    expect(follow("Draft \n", { from: "Draft", to: "Published" })).toBe(
      "Published"
    )
  })
})
