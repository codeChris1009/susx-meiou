import { afterEach, describe, expect, it, vi } from "vitest"

import { site } from "@/site"

import {
  createLink,
  links,
  messages,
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
