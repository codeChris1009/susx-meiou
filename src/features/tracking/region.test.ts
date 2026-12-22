import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { recordableOf } from "./region"

describe("recordableOf", () => {
  it("takes only a clear yes", () => {
    expect(recordableOf({ recordable: true })).toBe(true)
    for (const body of [
      { recordable: false },
      { recordable: "true" },
      {},
      null,
    ])
      expect(recordableOf(body)).toBe(false)
  })
})

describe("onRecordable", () => {
  // The answer is module state, asked once a page: each test loads the module afresh
  beforeEach(() => vi.resetModules())
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  const reply = (body: unknown, status = 200) => {
    const fetched = vi.fn(async () => Response.json(body, { status }))
    vi.stubGlobal("fetch", fetched)
    return fetched
  }

  it("asks the API once, and tells every listener of a yes", async () => {
    const fetched = reply({ recordable: true })
    const { onRecordable, recordable } = await import("./region")
    const first = vi.fn()
    const second = vi.fn()

    expect(recordable()).toBe(false)
    onRecordable(first)
    onRecordable(second)
    await vi.waitFor(() => expect(second).toHaveBeenCalled())

    expect(first).toHaveBeenCalledOnce()
    expect(recordable()).toBe(true)
    expect(fetched).toHaveBeenCalledOnce()
  })

  it.each([
    ["a no", { recordable: false }, 200],
    ["a failure", { recordable: true }, 500],
  ])("stays quiet on %s", async (_, body, status) => {
    const fetched = reply(body, status)
    vi.spyOn(console, "warn").mockImplementation(() => undefined)
    const { onRecordable, recordable } = await import("./region")
    const listener = vi.fn()

    onRecordable(listener)
    await vi.waitFor(() => expect(fetched).toHaveBeenCalled())
    await new Promise((resolve) => setTimeout(resolve))

    expect(listener).not.toHaveBeenCalled()
    expect(recordable()).toBe(false)
  })
})
