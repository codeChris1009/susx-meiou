import { afterEach, describe, expect, it, vi } from "vitest"

import { site } from "@/site"

import { linkCode, onSite, optedOut, withoutCode } from "./beacon"

describe("linkCode", () => {
  it("reads a link code from the query string", () => {
    expect(linkCode("?r=k3f9x2")).toBe("k3f9x2")
    expect(linkCode("?lang=ja&r=k3f9x2")).toBe("k3f9x2")
  })

  it("ignores anything that is not a code", () => {
    expect(linkCode("")).toBeNull()
    expect(linkCode("?r=K3F9X2")).toBeNull()
    expect(linkCode("?r=abc")).toBeNull()
    expect(linkCode("?r=<script>")).toBeNull()
  })
})

describe("withoutCode", () => {
  it("drops only the code from the address", () => {
    expect(withoutCode("https://x.dev/work?r=k3f9x2&lang=ja#films")).toBe(
      "/work?lang=ja#films"
    )
    expect(withoutCode("https://x.dev/?r=k3f9x2")).toBe("/")
  })
})

describe("optedOut", () => {
  it("honours Do Not Track and Global Privacy Control", () => {
    expect(optedOut({ doNotTrack: "1" } as Navigator)).toBe(true)
    expect(
      optedOut({ doNotTrack: null, globalPrivacyControl: true } as Navigator & {
        globalPrivacyControl: boolean
      })
    ).toBe(true)
    expect(optedOut({ doNotTrack: "0" } as Navigator)).toBe(false)
  })
})

describe("onSite", () => {
  it("is the published site's origin, so the live page reports its visits", () => {
    expect(onSite(new URL(site.url).origin)).toBe(true)
  })

  it("is nowhere else: a local preview, a dev server or another host stays silent", () => {
    for (const origin of [
      "http://localhost:5180",
      "http://localhost:5179",
      "http://127.0.0.1:4173",
      "http://susx-meiou.susx.workers.dev",
      "https://copy.example.com",
    ])
      expect(onSite(origin), origin).toBe(false)
  })
})

/**
 * The beacon as a visitor's page loads it: on the published site, arriving through a tracking link. `open` goes with
 * fetch and the rest with sendBeacon; both are noted in the order they leave. The API answers the region question with
 * `recordable`, and has done so already unless `placed` is false
 */
async function arrive({
  choice = null as string | null,
  dnt = false,
  held = false,
  recordable = true,
  placed = true,
} = {}) {
  const sent: Record<string, unknown>[] = []
  const note = (body: unknown) =>
    sent.push(JSON.parse(String(body)) as Record<string, unknown>)
  const kept = new Map<string, string>(choice ? [["consent", choice]] : [])
  const events = new EventTarget()
  const replaceState = vi.fn()
  const url = new URL("/work/fovea/?r=k3f9x2", site.url)

  vi.stubGlobal("window", events)
  vi.stubGlobal("addEventListener", events.addEventListener.bind(events))
  vi.stubGlobal("removeEventListener", events.removeEventListener.bind(events))
  vi.stubGlobal("location", url)
  vi.stubGlobal("history", { state: null, replaceState })
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => kept.set(key, value),
  })
  vi.stubGlobal("navigator", {
    doNotTrack: dnt ? "1" : null,
    language: "de-DE",
    sendBeacon: (_: string, body: unknown) => {
      note(body)
      return true
    },
  })
  /** Answers `open`, which a `held` one waits for */
  let answer = () => {}
  vi.stubGlobal("fetch", (address: string, init: RequestInit) => {
    if (address.endsWith("/api/beacon/region"))
      return Promise.resolve(Response.json({ recordable }))
    note(init.body)
    return new Promise<Response>((resolve) => {
      answer = () => resolve(new Response(null, { status: 204 }))
      if (!held) answer()
    })
  })

  vi.resetModules()
  const beacon = await import("./beacon")
  const { choose } = await import("./consent")
  if (placed) {
    // The banner has asked by the time a visitor can answer it
    const region = await import("./region")
    region.onRecordable(() => undefined)
    await new Promise((done) => setTimeout(done))
  }
  /** What has left the page, once everything waiting on `open` has had its turn */
  const types = async () => {
    await new Promise((done) => setTimeout(done))
    return sent.map((one) => one.type)
  }
  return {
    ...beacon,
    choose,
    sent,
    types,
    replaceState,
    answer: () => answer(),
  }
}

describe("the beacon and the visitor's choice", () => {
  afterEach(() => vi.unstubAllGlobals())

  it("sends nothing before an answer, and takes the code off the address all the same", async () => {
    const page = await arrive()
    page.startVisit()
    page.track("download", { target: "en-US" })
    page.trackView("case/fovea")()

    expect(await page.types()).toEqual([])
    expect(page.replaceState).toHaveBeenCalledWith(null, "", "/work/fovea/")
  })

  it("sends nothing after a no", async () => {
    const page = await arrive({ choice: "no" })
    page.startVisit()
    const leave = page.trackView("case/fovea")
    leave()

    expect(await page.types()).toEqual([])
  })

  it("starts the visit on a yes, with the code it arrived by and what is on screen, and nothing done before", async () => {
    const page = await arrive()
    const leave = page.trackView("case/fovea")
    page.startVisit()
    page.track("download", { target: "en-US" })

    page.choose("yes")
    leave()

    expect(await page.types()).toEqual(["open", "view", "leave"])
    expect(page.sent[0]).toMatchObject({
      code: "k3f9x2",
      locale: "de-DE",
      target: "/work/fovea/",
    })
    expect(page.sent[1]).toMatchObject({ target: "case/fovea" })
    expect(new Set(page.sent.map((one) => one.visit)).size).toBe(1)
  })

  it("sends open first even when a work is on screen before the visit starts", async () => {
    // A case page's effect runs before the root's, and the API drops an event of a visit it has not seen open
    const page = await arrive({ choice: "yes" })
    page.trackView("case/fovea")
    page.startVisit()

    expect(await page.types()).toEqual(["open", "view"])
  })

  it("opens the visit once, and stops at a change of mind", async () => {
    const page = await arrive({ choice: "yes" })
    page.startVisit()
    const leave = page.trackView("case/fovea")
    expect(await page.types()).toEqual(["open", "view"])

    page.choose("no")
    leave()
    page.choose("yes")
    page.track("download", { target: "en-US" })
    expect(await page.types()).toEqual(["open", "view", "download"])
  })

  it("drops what still waits for open when the answer turns to no", async () => {
    const page = await arrive({ choice: "yes", held: true })
    page.startVisit()
    page.track("download", { target: "en-US" })

    page.choose("no")
    page.answer()

    expect(await page.types()).toEqual(["open"])
  })

  it("opens the visit when the region answers, for a visitor who agreed before", async () => {
    const page = await arrive({ choice: "yes", placed: false })
    page.startVisit()
    page.trackView("case/fovea")

    expect(await page.types()).toEqual(["open", "view"])
  })

  it("sends nothing from where nothing is recorded, whatever was answered before", async () => {
    const page = await arrive({ choice: "yes", recordable: false })
    page.startVisit()
    page.trackView("case/fovea")()
    page.track("download", { target: "en-US" })
    page.choose("yes")

    expect(await page.types()).toEqual([])
  })

  it("does not ask a browser that already said no", async () => {
    const page = await arrive({ choice: "yes", dnt: true })
    page.startVisit()
    page.trackView("case/fovea")()

    expect(page.askable).toBe(false)
    expect(await page.types()).toEqual([])
  })
})
