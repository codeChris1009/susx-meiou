import { afterEach, describe, expect, it, vi } from "vitest"

import { site } from "@/site"

import {
  createLink,
  dashboard,
  drafts,
  links,
  messages,
  latestPublish,
  publishDrafts,
  saveDraft,
  session,
  signInUrl,
  trackingUrl,
  visits,
} from "./api"

/** meiou-admin answering every call with `response`, or failing the way an unreachable or refusing host does */
function answer(response: Response | Error) {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => {
    if (response instanceof Error) throw response
    return response
  })
  vi.stubGlobal("fetch", fetch)
  return fetch
}

const json = (body: unknown, status = 200) => Response.json(body, { status })

const LINK = {
  code: "k3f9x2",
  label: "Example · SWE",
  created_at: "2026-12-09T12:00:00.000Z",
  first_opened_at: null,
  visits: 0,
  companies: null,
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("meiou-admin's API", () => {
  it("sends Access's cookie and the marker, and never follows Access's redirect", async () => {
    const fetch = answer(json({ admin: true }))
    expect(await session()).toEqual({ ok: true, data: { admin: true } })
    expect(fetch).toHaveBeenCalledWith(`${site.admin}/api/session`, {
      method: "GET",
      credentials: "include",
      redirect: "error",
      headers: { "x-meiou-admin": "1" },
      body: undefined,
    })
  })

  it("posts a new link's label as JSON", async () => {
    const made = { code: "k3f9x2", url: trackingUrl("k3f9x2") }
    const fetch = answer(json(made, 201))
    expect(await createLink("Example · SWE")).toEqual({ ok: true, data: made })
    expect(fetch).toHaveBeenCalledWith(`${site.admin}/api/links`, {
      method: "POST",
      credentials: "include",
      redirect: "error",
      headers: { "x-meiou-admin": "1", "Content-Type": "application/json" },
      body: JSON.stringify({ label: "Example · SWE" }),
    })
  })

  it("reads links, one link's visits and recent messages", async () => {
    answer(json([LINK]))
    expect(await links()).toEqual({ ok: true, data: [LINK] })

    const visit = {
      started_at: "2026-12-09T12:01:00.000Z",
      organization: "Example Telecom Co., Ltd.",
      network: "consumer",
      country: "TW",
      locale: "zh-TW",
      events: [
        { at: "2026-12-09T12:01:00.000Z", type: "open", target: "/", ms: null },
        {
          at: "2026-12-09T12:02:00.000Z",
          type: "leave",
          target: "case/fovea",
          ms: 65_000,
        },
      ],
    }
    let fetch = answer(json([visit]))
    expect(await visits("k3f9x2")).toEqual({ ok: true, data: [visit] })
    expect(fetch.mock.calls[0]?.[0]).toBe(`${site.admin}/api/links/k3f9x2`)

    const message = {
      id: 7,
      received_at: "2026-12-09T12:03:00.000Z",
      name: "Ada",
      email: "ada@example.com",
      company: null,
      body: "Hello\nthere",
      locale: "en-GB",
    }
    fetch = answer(json([message]))
    expect(await messages(90)).toEqual({ ok: true, data: [message] })
    expect(fetch.mock.calls[0]?.[0]).toBe(`${site.admin}/api/messages?days=90`)
  })

  it("reads the dashboard for a period", async () => {
    const figures = {
      visits: 12,
      linked: 3,
      downloads: 2,
      messages: 1,
      reach: { works: 6, cases: 4, cv: 2 },
      networks: { company: 3, consumer: 8, unknown: 1 },
      companies: [{ organization: "Example Corp", visits: 3 }],
      languages: [
        { locale: "zh-TW", visits: 11 },
        { locale: null, visits: 1 },
      ],
      cases: [
        { slug: "fovea", views: 4, median_ms: 95_000, presents: 1 },
        { slug: "overview", views: 0, median_ms: null, presents: 1 },
      ],
    }
    const fetch = answer(json(figures))
    expect(await dashboard(90)).toEqual({ ok: true, data: figures })
    expect(fetch.mock.calls[0]?.[0]).toBe(`${site.admin}/api/dashboard?days=90`)

    answer(json({ ...figures, reach: { works: 6, cases: 4 } }))
    expect(await dashboard(30)).toEqual({
      ok: false,
      failure: { kind: "shape" },
    })
    answer(
      json({ ...figures, cases: [{ ...figures.cases[0], median_ms: "95" }] })
    )
    expect(await dashboard(30)).toEqual({
      ok: false,
      failure: { kind: "shape" },
    })
  })

  it("reads the drafts, and saves one with PUT", async () => {
    const draft = {
      key: "hero.title",
      locale: "zh-TW",
      text: "做出能用的東西",
      saved_at: "2026-12-09T12:04:00.000Z",
      published: "做出好用的東西",
      stale: false,
    }
    let fetch = answer(json([draft]))
    expect(await drafts()).toEqual({ ok: true, data: [draft] })
    expect(fetch.mock.calls[0]?.[0]).toBe(`${site.admin}/api/drafts`)

    fetch = answer(json([]))
    expect(await saveDraft("hero.title", "zh-TW", "做出好用的東西")).toEqual({
      ok: true,
      data: [],
    })
    expect(fetch).toHaveBeenCalledWith(`${site.admin}/api/drafts`, {
      method: "PUT",
      credentials: "include",
      redirect: "error",
      headers: { "x-meiou-admin": "1", "Content-Type": "application/json" },
      body: JSON.stringify({
        key: "hero.title",
        locale: "zh-TW",
        text: "做出好用的東西",
      }),
    })

    answer(json([{ ...draft, published: null, stale: true }]))
    expect(await drafts()).toEqual({
      ok: true,
      data: [{ ...draft, published: null, stale: true }],
    })
    answer(json([{ ...draft, stale: "no" }]))
    expect(await drafts()).toEqual({ ok: false, failure: { kind: "shape" } })
  })

  it("passes on why a draft was turned down", async () => {
    answer(json({ refusal: "placeholders" }, 400))
    expect(await saveDraft("hero.title", "en-US", "Hi")).toEqual({
      ok: false,
      failure: { kind: "refused", refusal: "placeholders" },
    })

    // A malformed call answers 400 with nothing to read, and another status keeps its body to itself
    answer(new Response(null, { status: 400 }))
    expect(await saveDraft("hero.title", "en-US", "Hi")).toEqual({
      ok: false,
      failure: { kind: "status", status: 400 },
    })
    answer(json({ refusal: "key" }, 403))
    expect(await saveDraft("hero.title", "en-US", "Hi")).toEqual({
      ok: false,
      failure: { kind: "status", status: 403 },
    })
  })

  it("starts a publish and reads back where to follow it", async () => {
    const url = "https://github.com/owner/site/actions/runs/42"
    const fetch = answer(json({ url }, 202))
    expect(await publishDrafts()).toEqual({ ok: true, data: { url } })
    expect(fetch).toHaveBeenCalledWith(`${site.admin}/api/publish`, {
      method: "POST",
      credentials: "include",
      redirect: "error",
      headers: { "x-meiou-admin": "1" },
      body: undefined,
    })

    answer(json({ refusal: "nothing" }, 400))
    expect(await publishDrafts()).toEqual({
      ok: false,
      failure: { kind: "refused", refusal: "nothing" },
    })
  })

  it("reads how the latest publish stands", async () => {
    const url = "https://github.com/owner/site/actions/runs/42"
    const run = { url, state: "running" }
    const fetch = answer(json({ run }))
    expect(await latestPublish()).toEqual({ ok: true, data: { run } })
    expect(fetch).toHaveBeenCalledWith(`${site.admin}/api/publish`, {
      method: "GET",
      credentials: "include",
      redirect: "error",
      headers: { "x-meiou-admin": "1" },
      body: undefined,
    })

    answer(json({ run: null }))
    expect(await latestPublish()).toEqual({ ok: true, data: { run: null } })

    answer(json({ run: { url, state: "queued" } }))
    expect(await latestPublish()).toEqual({
      ok: false,
      failure: { kind: "shape" },
    })
  })

  it("says why a call came back empty-handed", async () => {
    answer(new TypeError("Failed to fetch"))
    expect(await links()).toEqual({ ok: false, failure: { kind: "network" } })

    answer(new Response(null, { status: 503 }))
    expect(await links()).toEqual({
      ok: false,
      failure: { kind: "status", status: 503 },
    })

    answer(json([{ ...LINK, visits: "3" }]))
    expect(await links()).toEqual({ ok: false, failure: { kind: "shape" } })

    answer(new Response("<!doctype html>", { status: 200 }))
    expect(await links()).toEqual({ ok: false, failure: { kind: "shape" } })

    answer(json({ admin: false }))
    expect(await session()).toEqual({ ok: false, failure: { kind: "shape" } })
  })

  it("signs in through meiou-admin and comes back to the same page, marked", () => {
    // /login takes the way back as a path on the site, and sends a full address to the front page instead
    expect(signInUrl(`${site.url}/zh-TW/cases/fovea/?p=3#top`)).toBe(
      `${site.admin}/login?next=${encodeURIComponent("/zh-TW/cases/fovea/?p=3&admin=back#top")}`
    )
    expect(signInUrl(`${site.url}/?admin`)).toBe(
      `${site.admin}/login?next=${encodeURIComponent("/?admin=back")}`
    )
  })
})
