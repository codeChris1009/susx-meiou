import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/** A browser's storage, or one that refuses every write, as a full or locked-down one does */
function storage(refuses = false) {
  const kept = new Map<string, string>()
  return {
    kept,
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (refuses) throw new Error("QuotaExceededError")
      kept.set(key, value)
    },
  }
}

async function load() {
  vi.resetModules()
  return await import("./consent")
}

beforeEach(() => {
  const events = new EventTarget()
  vi.stubGlobal("window", events)
  vi.stubGlobal("addEventListener", events.addEventListener.bind(events))
  vi.stubGlobal("removeEventListener", events.removeEventListener.bind(events))
})
afterEach(() => vi.unstubAllGlobals())

describe("consent", () => {
  it("is no answer until the visitor gives one, then keeps it for later pages", async () => {
    const kept = storage()
    vi.stubGlobal("localStorage", kept)
    const first = await load()
    expect(first.consent()).toBeNull()

    first.choose("yes")
    expect(first.consent()).toBe("yes")
    expect((await load()).consent()).toBe("yes")
  })

  it("reads anything else in storage as no answer", async () => {
    const kept = storage()
    kept.kept.set("consent", "maybe")
    vi.stubGlobal("localStorage", kept)
    expect((await load()).consent()).toBeNull()
  })

  it("holds the latest choice for this page when the browser will not store it", async () => {
    const kept = storage(true)
    kept.kept.set("consent", "yes")
    vi.stubGlobal("localStorage", kept)
    const page = await load()

    page.choose("no")
    expect(page.consent()).toBe("no")
  })

  it("tells whoever is listening, until they stop", async () => {
    vi.stubGlobal("localStorage", storage())
    const { choose, onConsent } = await load()
    const heard = vi.fn()
    const stop = onConsent(heard)

    choose("yes")
    stop()
    choose("no")
    expect(heard).toHaveBeenCalledTimes(1)
  })
})
