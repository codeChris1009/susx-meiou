import { describe, expect, it } from "vitest"

import { api } from "@/lib/api"
import { site } from "@/site"

import { type Draft, outcomeOf, send } from "./contact"
import { TEST_SITE_KEY, siteKey } from "./turnstile"

const DRAFT: Draft = {
  name: "Ada Lovelace",
  email: "ada@example.com",
  company: "",
  message: "We would like to talk about a role.",
}

describe("sending the contact form", () => {
  it("posts JSON as a CORS simple request, with the page's language and the token", async () => {
    const calls: [string, RequestInit][] = []
    const post = (async (url: string, init: RequestInit) => {
      calls.push([url, init])
      return new Response(null, { status: 204 })
    }) as typeof fetch

    expect(await send(DRAFT, "0.token", "en-GB", post)).toBe("sent")

    const [url, init] = calls[0]
    expect(url).toBe(`${api}/api/contact`)
    expect(init.method).toBe("POST")
    // No headers: a string body goes as text/plain, which needs no preflight
    expect(init.headers).toBeUndefined()
    expect(JSON.parse(init.body as string)).toEqual({
      ...DRAFT,
      locale: "en-GB",
      token: "0.token",
    })
  })

  it("reads the API's answer", () => {
    expect(outcomeOf(204)).toBe("sent")
    expect(outcomeOf(403)).toBe("refused")
    expect(outcomeOf(422)).toBe("invalid")
    expect(outcomeOf(413)).toBe("invalid")
    expect(outcomeOf(503)).toBe("failed")
    expect(outcomeOf(500)).toBe("failed")
  })

  it("reports a network failure instead of throwing", async () => {
    const offline = (() =>
      Promise.reject(new TypeError("Failed to fetch"))) as typeof fetch

    expect(await send(DRAFT, "0.token", "en-US", offline)).toBe("failed")
  })
})

describe("the Turnstile site key", () => {
  it("is the site's own, not the test key that only a test secret accepts", () => {
    // Shipping the test key would get every message on the live site refused (403)
    expect(site.turnstile).not.toBe(TEST_SITE_KEY)
  })

  it("is the site's own only on the site, and the test key anywhere else", () => {
    expect(siteKey(new URL(site.url).origin)).toBe(site.turnstile)
    expect(siteKey("http://localhost:5179")).toBe(TEST_SITE_KEY)
    expect(siteKey(`${new URL(site.url).origin}.example.com`)).toBe(
      TEST_SITE_KEY
    )
  })
})
