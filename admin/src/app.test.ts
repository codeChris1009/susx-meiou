import {
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  SignJWT,
  type JWK,
  type JWTPayload,
} from "jose"
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"
import { ASSERTION } from "./access"
import type { Env } from "./config"
import type { Edge, Post } from "./notify"
import { createWorker, MARKER } from "./app"

const SITE = "https://site.example"
const TEAM = "https://team.cloudflareaccess.com"
const AUDIENCE = "a1".repeat(32)
const WEBHOOK = "https://discord.com/api/webhooks/1/s3cr3t"
const ENV = {
  SITE_ORIGIN: SITE,
  TEAM_DOMAIN: TEAM,
  POLICY_AUD: AUDIENCE,
  ADMIN_EMAIL: " Alan@Example.com ",
  DISCORD_WEBHOOK_URL: WEBHOOK,
} satisfies Env

/** The key Access signs with, the public half it publishes, and a key it never published */
let access: CryptoKey
let published: JWK
let stranger: CryptoKey

beforeAll(async () => {
  const pair = await generateKeyPair("RS256")
  access = pair.privateKey
  published = { ...(await exportJWK(pair.publicKey)), kid: "k", alg: "RS256" }
  stranger = (await generateKeyPair("RS256")).privateKey
})

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {})
  vi.spyOn(console, "error").mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
})

const now = () => Math.floor(Date.now() / 1000)

/** A token as Access issues it for Alan, with `claims` changed; a claim set to `undefined` is left out */
function token(claims: JWTPayload = {}, key = access): Promise<string> {
  return new SignJWT({
    iss: TEAM,
    aud: [AUDIENCE],
    email: "alan@example.com",
    type: "app",
    iat: now(),
    nbf: now(),
    exp: now() + 8 * 60 * 60,
    ...claims,
  })
    .setProtectedHeader({ alg: "RS256", kid: "k" })
    .sign(key)
}

/** Everything the Worker logged */
function logged(): string {
  const calls = [
    ...vi.mocked(console.warn).mock.calls,
    ...vi.mocked(console.error).mock.calls,
  ]
  return calls.flat().join("\n")
}

function harness(env: Env = ENV, post?: Post) {
  const sent: { url: string; body: unknown }[] = []
  const worker = createWorker({
    keys: () => createLocalJWKSet({ keys: [published] }),
    post:
      post ??
      (async (url, init) => {
        sent.push({ url, body: JSON.parse(String(init.body)) })
        return new Response(null, { status: 204 })
      }),
  })
  /** The Worker's answer to `path`, once the work it left for after the response is done */
  async function send(path: string, init?: RequestInit, cf?: Edge) {
    const pending: Promise<unknown>[] = []
    const request = Object.assign(
      new Request(`https://admin.example${path}`, init),
      { cf }
    )
    const response = await worker.fetch(request, env, {
      waitUntil: (promise) => pending.push(promise),
    })
    await Promise.all(pending)
    return response
  }
  return { sent, send }
}

/** A header to set, or `null` to leave out */
type Change = Record<string, string | null>

/** A call from the site's admin mode as the browser sends it, with `change` applied */
async function call(change: Change = {}): Promise<RequestInit> {
  const headers = new Headers({
    Origin: SITE,
    [MARKER]: "1",
    [ASSERTION]: await token(),
  })
  for (const [name, value] of Object.entries(change)) {
    if (value === null) headers.delete(name)
    else headers.set(name, value)
  }
  return { headers }
}

function read(response: Response, names: string[]) {
  return Object.fromEntries(
    names.map((name) => [name, response.headers.get(name)])
  )
}

describe("settings", () => {
  it.each(Object.keys(ENV))("serves nothing without %s", async (name) => {
    const { send } = harness({ ...ENV, [name]: undefined })
    const response = await send("/api/session", await call())
    expect(response.status).toBe(503)
    expect(response.headers.get("Access-Control-Allow-Origin")).toBeNull()
    expect(logged()).toContain(name)
  })

  it.each([
    ["SITE_ORIGIN", "site.example"],
    ["TEAM_DOMAIN", "https://team.example"],
    ["TEAM_DOMAIN", "http://team.cloudflareaccess.com"],
    ["ADMIN_EMAIL", "alan"],
    ["DISCORD_WEBHOOK_URL", "https://hooks.example/api/webhooks/1/s3cr3t"],
  ])(
    "serves nothing with %s set to %s, and logs only its name",
    async (name, value) => {
      const { send } = harness({ ...ENV, [name]: value })
      const response = await send("/api/session", await call())
      expect(response.status).toBe(503)
      expect(logged()).toContain(name)
      expect(logged()).not.toContain(value)
    }
  )
})

describe("GET /api/session", () => {
  it("tells the site that Alan is signed in", async () => {
    const response = await harness().send("/api/session", await call())
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ admin: true })
    expect(
      read(response, [
        "Access-Control-Allow-Origin",
        "Access-Control-Allow-Credentials",
        "Cache-Control",
        "X-Content-Type-Options",
        "Vary",
      ])
    ).toEqual({
      "Access-Control-Allow-Origin": SITE,
      "Access-Control-Allow-Credentials": "true",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      Vary: "Origin",
    })
  })

  // [who, the change to the site's call, status, whether the site may read the refusal]
  const strangers: [string, () => Promise<Change>, number, boolean][] = [
    [
      "another origin",
      async () => ({ Origin: "https://x.susx.workers.dev" }),
      403,
      false,
    ],
    ["a call without an origin", async () => ({ Origin: null }), 403, false],
    [
      "a call without the admin header",
      async () => ({ [MARKER]: null }),
      403,
      true,
    ],
    ["a call without a token", async () => ({ [ASSERTION]: null }), 401, true],
    [
      "an expired token",
      async () => ({ [ASSERTION]: await token({ exp: now() - 60 }) }),
      401,
      true,
    ],
    [
      "a token not valid yet",
      async () => ({ [ASSERTION]: await token({ nbf: now() + 600 }) }),
      401,
      true,
    ],
    [
      "a token without an expiry",
      async () => ({ [ASSERTION]: await token({ exp: undefined }) }),
      401,
      true,
    ],
    [
      "a token for another application",
      async () => ({ [ASSERTION]: await token({ aud: ["b2".repeat(32)] }) }),
      401,
      true,
    ],
    [
      "a token from another team",
      async () => ({
        [ASSERTION]: await token({ iss: "https://x.cloudflareaccess.com" }),
      }),
      401,
      true,
    ],
    [
      "a token signed with a key Access never published",
      async () => ({ [ASSERTION]: await token({}, stranger) }),
      401,
      true,
    ],
    [
      "a token without an email",
      async () => ({ [ASSERTION]: await token({ email: undefined }) }),
      401,
      true,
    ],
    [
      "a token for another email",
      async () => ({ [ASSERTION]: await token({ email: "eve@example.com" }) }),
      403,
      true,
    ],
  ]

  it.each(strangers)("turns away %s", async (_, change, status, readable) => {
    const response = await harness().send(
      "/api/session",
      await call(await change())
    )
    expect(response.status).toBe(status)
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(
      readable ? SITE : null
    )
    expect(logged()).not.toContain("eyJ")
    expect(logged()).not.toContain("eve@example.com")
  })

  it("answers the site's preflight, and no one else's", async () => {
    const { send } = harness()
    const preflight = (origin: string) =>
      send("/api/session", {
        method: "OPTIONS",
        headers: {
          Origin: origin,
          "Access-Control-Request-Method": "GET",
          "Access-Control-Request-Headers": MARKER,
        },
      })
    const site = await preflight(SITE)
    expect(site.status).toBe(204)
    expect(
      read(site, [
        "Access-Control-Allow-Origin",
        "Access-Control-Allow-Credentials",
        "Access-Control-Allow-Methods",
        "Access-Control-Allow-Headers",
      ])
    ).toEqual({
      "Access-Control-Allow-Origin": SITE,
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Methods": "GET",
      "Access-Control-Allow-Headers": MARKER,
    })
    const other = await preflight("https://x.susx.workers.dev")
    expect(other.status).toBe(403)
    expect(other.headers.get("Access-Control-Allow-Origin")).toBeNull()
  })

  it.each([
    ["POST", "/api/session", 405],
    ["GET", "/api/drafts", 404],
    ["GET", "/", 404],
    ["POST", "/login", 405],
  ])("answers %s %s with %i", async (method, path, status) => {
    const response = await harness().send(path, { ...(await call()), method })
    expect(response.status).toBe(status)
  })
})

describe("GET /login", () => {
  it("sends Alan back to the page he came from and tells Discord", async () => {
    const { send, sent } = harness()
    const response = await send(
      `/login?next=${encodeURIComponent("/zh-TW/?admin")}`,
      { headers: { [ASSERTION]: await token() } },
      { asOrganization: "**Acme** @everyone", country: "TW" }
    )
    expect(response.status).toBe(303)
    expect(response.headers.get("Location")).toBe(`${SITE}/zh-TW/?admin`)
    expect(sent).toEqual([
      {
        url: WEBHOOK,
        body: {
          content: String.raw`後台登入 · \*\*Acme\*\* \@everyone · TW`,
          allowed_mentions: { parse: [] },
          flags: 4,
        },
      },
    ])
  })

  it.each([
    "https://evil.example/",
    "//evil.example/",
    "/\\evil.example/",
    "//exa mple/",
    "zh-TW/",
    undefined,
  ])("sends next=%s to the front page in admin mode", async (next) => {
    const query = next === undefined ? "" : `?next=${encodeURIComponent(next)}`
    const response = await harness().send(`/login${query}`, {
      headers: { [ASSERTION]: await token() },
    })
    expect(response.status).toBe(303)
    expect(response.headers.get("Location")).toBe(`${SITE}/?admin`)
  })

  it("lets no one else in and tells Discord nothing", async () => {
    const { send, sent } = harness()
    expect((await send("/login")).status).toBe(401)
    const eve = await token({ email: "eve@example.com" })
    expect(
      (await send("/login", { headers: { [ASSERTION]: eve } })).status
    ).toBe(403)
    expect(sent).toEqual([])
  })

  it("signs Alan in when Discord cannot be reached, and keeps the webhook out of the log", async () => {
    const { send } = harness(ENV, async () => {
      throw new TypeError("fetch failed")
    })
    const response = await send("/login", {
      headers: { [ASSERTION]: await token() },
    })
    expect(response.status).toBe(303)
    expect(logged()).toContain("Discord could not be reached (TypeError)")
    expect(logged()).not.toContain("s3cr3t")
  })
})
