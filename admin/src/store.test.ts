import { describe, expect, it } from "vitest"
import { sqlite } from "../test/sqlite"
import { createLink } from "./store"

describe("createLink", () => {
  /** Random bytes that are always `byte` */
  const always = (byte: number) => (bytes: Uint8Array<ArrayBuffer>) => {
    bytes.fill(byte)
  }

  it("draws again for a byte that would favour the alphabet's first letters", async () => {
    const db = sqlite()
    const bytes = [255, 0, 1, 2, 3, 4, 5]
    const code = await createLink(db, "Acme", (out) => {
      out[0] = bytes.shift() ?? 0
    })
    expect(code).toBe("abcdef")
  })

  it("gives up after three codes that are all taken", async () => {
    const db = sqlite()
    expect(await createLink(db, "first", always(0))).toBe("aaaaaa")
    expect(await createLink(db, "second", always(0))).toBeNull()
    expect(db.raw.prepare("SELECT label FROM links").all()).toEqual([
      { label: "first" },
    ])
  })
})
