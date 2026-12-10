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
import type { Edge } from "./edge"
import type { Post } from "./notify"
import { garbled } from "../test/garbled"
import { sqlite } from "../test/sqlite"
import { createWorker, LABEL_LENGTH, MARKER } from "./app"
import { publishedText } from "./drafts"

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

/** The moment the Worker takes for now */
const NOW = new Date("2026-12-09T12:00:00.000Z")

/** A Worker over a fresh database; `env` replaces the settings, and may take `DB` away */
function harness(env: Env = ENV, post?: Post) {
  const sent: { url: string; body: unknown }[] = []
  const db = sqlite()
  const settings: Env = { DB: db, ...env }
  const worker = createWorker({
    now: () => NOW,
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
    const response = await worker.fetch(request, settings, {
      waitUntil: (promise) => pending.push(promise),
    })
    await Promise.all(pending)
    return response
  }
  return { sent, send, db }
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
  it.each([...Object.keys(ENV), "DB"])(
    "serves nothing without %s",
    async (name) => {
      const { send } = harness({ ...ENV, [name]: undefined })
      const response = await send("/api/session", await call())
      expect(response.status).toBe(503)
      expect(response.headers.get("Access-Control-Allow-Origin")).toBeNull()
      expect(logged()).toContain(name)
    }
  )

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
      "Access-Control-Allow-Headers": `${MARKER}, Content-Type`,
    })
    const other = await preflight("https://x.susx.workers.dev")
    expect(other.status).toBe(403)
    expect(other.headers.get("Access-Control-Allow-Origin")).toBeNull()
  })

  it.each([
    ["POST", "/api/session", 405],
    ["GET", "/api/sql", 404],
    ["DELETE", "/api/drafts", 405],
    ["POST", "/api/drafts", 405],
    ["DELETE", "/api/links", 405],
    ["POST", "/api/messages", 405],
    ["GET", "/api/links/ABCDEF", 404],
    ["GET", "/api/links/abc", 404],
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

describe("sign-ins", () => {
  it("records each token once and tells Discord on its first request, whatever the path", async () => {
    const { send, sent, db } = harness()
    const first = await call()
    const cf = { asOrganization: "HiNet", country: "TW" }
    expect((await send("/api/links", first, cf)).status).toBe(200)
    expect((await send("/api/session", first, cf)).status).toBe(200)
    expect((await send("/login", first, cf)).status).toBe(303)
    expect(sent.map(({ body }) => body)).toEqual([
      expect.objectContaining({ content: "後台登入 · HiNet · TW" }),
    ])
    const rows = db.raw.prepare("SELECT * FROM logins").all()
    expect(rows).toEqual([
      {
        token: expect.stringMatching(/^[\da-f]{64}$/),
        at: NOW.toISOString(),
        organization: "HiNet",
        country: "TW",
      },
    ])
    const raw = new Headers(first.headers).get(ASSERTION) ?? ""
    expect(JSON.stringify(rows)).not.toContain(raw)

    const second = await call({ [ASSERTION]: await token({ iat: now() + 1 }) })
    expect((await send("/api/session", second)).status).toBe(200)
    expect(sent).toHaveLength(2)
  })

  it("names the network readably when Cloudflare passes its name on garbled", async () => {
    const { send, sent, db } = harness()
    const cf = {
      asOrganization: `Example Telecom Co., Ltd., ${garbled("中文地址:台北市")}`,
      country: "TW",
    }
    expect((await send("/api/session", await call(), cf)).status).toBe(200)
    expect(sent.map(({ body }) => body)).toEqual([
      expect.objectContaining({
        content: "後台登入 · Example Telecom Co., Ltd. · TW",
      }),
    ])
    expect(db.raw.prepare("SELECT organization FROM logins").all()).toEqual([
      { organization: "Example Telecom Co., Ltd." },
    ])
  })

  it("serves nothing past Access's check while D1 cannot record the sign-in", async () => {
    const { send, sent, db } = harness()
    db.raw.exec("DROP TABLE logins")
    expect((await send("/api/session", await call())).status).toBe(503)
    const login = await send("/login", {
      headers: { [ASSERTION]: await token() },
    })
    expect(login.status).toBe(503)
    expect(sent).toEqual([])
    expect(logged()).toContain("the sign-in could not be recorded")
  })

  it("records nothing for a token that is not Alan's", async () => {
    const { send, db } = harness()
    const eve = await call({
      [ASSERTION]: await token({ email: "eve@example.com" }),
    })
    expect((await send("/api/session", eve)).status).toBe(403)
    expect(db.raw.prepare("SELECT * FROM logins").all()).toEqual([])
  })
})

/** A JSON POST from the admin mode */
async function post(
  body: unknown,
  type = "application/json"
): Promise<RequestInit> {
  const init = await call({ "Content-Type": type })
  return { ...init, method: "POST", body: JSON.stringify(body) }
}

describe("links", () => {
  it("makes a link and lists it, newest first", async () => {
    const { send } = harness()
    const made = await send(
      "/api/links",
      await post({ label: "  Acme · SWE  " })
    )
    expect(made.status).toBe(201)
    const { code, url } = (await made.json()) as { code: string; url: string }
    expect(code).toMatch(/^[a-hjkmnp-z2-9]{6}$/)
    expect(url).toBe(`${SITE}/?r=${code}`)
    await send("/api/links", await post({ label: "Beta" }))
    const listed = await send("/api/links", await call())
    expect(listed.status).toBe(200)
    expect(await listed.json()).toEqual([
      expect.objectContaining({ label: "Beta", visits: 0, companies: null }),
      expect.objectContaining({
        code,
        label: "Acme · SWE",
        first_opened_at: null,
      }),
    ])
  })

  it.each([
    ["no label", {}, "application/json"],
    ["an empty label", { label: "   " }, "application/json"],
    [
      "a label too long",
      { label: "字".repeat(LABEL_LENGTH + 1) },
      "application/json",
    ],
    ["a label that is not text", { label: 7 }, "application/json"],
    ["a body that is not an object", ["Acme"], "application/json"],
    ["a form", { label: "Acme" }, "text/plain"],
  ])("refuses %s", async (_, body, type) => {
    const { send, db } = harness()
    expect((await send("/api/links", await post(body, type))).status).toBe(400)
    expect(db.raw.prepare("SELECT * FROM links").all()).toEqual([])
  })

  it("takes a label of exactly the longest length", async () => {
    const response = await harness().send(
      "/api/links",
      await post({ label: "字".repeat(LABEL_LENGTH) })
    )
    expect(response.status).toBe(201)
  })

  it("shows a link's visits in order, each with what the visitor did", async () => {
    const { send, db } = harness()
    db.raw.exec(`
      INSERT INTO links (id, code, label) VALUES (1, 'k3f9x2', 'Acme'), (2, 'zzzzzz', 'Other');
      INSERT INTO visits (id, link_id, started_at, organization, network, country, locale) VALUES
        ('${"b".repeat(36)}', 1, '2026-12-08T10:00:00.000Z', 'Acme Corp', 'company', 'JP', 'ja'),
        ('${"a".repeat(36)}', 1, '2026-12-08T09:00:00.000Z', NULL, 'consumer', 'TW', 'zh-TW'),
        ('${"c".repeat(36)}', 2, '2026-12-08T08:00:00.000Z', NULL, 'unknown', NULL, NULL);
      INSERT INTO events (visit_id, at, type, target, ms) VALUES
        ('${"b".repeat(36)}', '2026-12-08T10:00:05.000Z', 'view', 'case/fovea', NULL),
        ('${"b".repeat(36)}', '2026-12-08T10:00:01.000Z', 'open', NULL, NULL),
        ('${"b".repeat(36)}', '2026-12-08T10:02:05.000Z', 'leave', 'case/fovea', 120000);
    `)
    const response = await send("/api/links/k3f9x2", await call())
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual([
      {
        started_at: "2026-12-08T09:00:00.000Z",
        organization: null,
        network: "consumer",
        country: "TW",
        locale: "zh-TW",
        events: [],
      },
      {
        started_at: "2026-12-08T10:00:00.000Z",
        organization: "Acme Corp",
        network: "company",
        country: "JP",
        locale: "ja",
        events: [
          {
            at: "2026-12-08T10:00:01.000Z",
            type: "open",
            target: null,
            ms: null,
          },
          {
            at: "2026-12-08T10:00:05.000Z",
            type: "view",
            target: "case/fovea",
            ms: null,
          },
          {
            at: "2026-12-08T10:02:05.000Z",
            type: "leave",
            target: "case/fovea",
            ms: 120000,
          },
        ],
      },
    ])
    expect((await send("/api/links/abcdef", await call())).status).toBe(404)
  })

  it("answers the site's preflight for a new link", async () => {
    const response = await harness().send("/api/links", {
      method: "OPTIONS",
      headers: {
        Origin: SITE,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": `${MARKER}, content-type`,
      },
    })
    expect(response.status).toBe(204)
    expect(read(response, ["Access-Control-Allow-Methods"])).toEqual({
      "Access-Control-Allow-Methods": "GET, POST",
    })
  })

  it("makes nothing for a call without the admin header", async () => {
    const { send, db } = harness()
    const init = await post({ label: "Acme" })
    const headers = new Headers(init.headers)
    headers.delete(MARKER)
    expect((await send("/api/links", { ...init, headers })).status).toBe(403)
    expect(db.raw.prepare("SELECT * FROM links").all()).toEqual([])
  })
})

describe("GET /api/messages", () => {
  function seeded() {
    const h = harness()
    h.db.raw.exec(`
      INSERT INTO messages (id, received_at, name, email, company, body, locale) VALUES
        (1, '2026-11-01T00:00:00.000Z', 'Old', 'old@example.com', NULL, 'Hi', 'en-US'),
        (2, '2026-12-01T00:00:00.000Z', 'Mid', 'mid@example.com', 'Acme', 'Hello', 'ja'),
        (3, '2026-12-09T11:00:00.000Z', 'New', 'new@example.com', NULL, 'Hey', NULL);
    `)
    return h
  }

  it("lists the last 30 days, newest first", async () => {
    const response = await seeded().send("/api/messages", await call())
    expect(response.status).toBe(200)
    const body = (await response.json()) as { name: string }[]
    expect(body.map(({ name }) => name)).toEqual(["New", "Mid"])
    expect(body[1]).toEqual({
      id: 2,
      received_at: "2026-12-01T00:00:00.000Z",
      name: "Mid",
      email: "mid@example.com",
      company: "Acme",
      body: "Hello",
      locale: "ja",
    })
  })

  it("looks back as many days as asked", async () => {
    const { send } = seeded()
    const all = await send("/api/messages?days=365", await call())
    expect(((await all.json()) as unknown[]).length).toBe(3)
    const one = await send("/api/messages?days=1", await call())
    expect(((await one.json()) as unknown[]).length).toBe(1)
  })

  it.each(["0", "366", "1.5", "-1", "", "30x", "0030"])(
    "refuses days=%s",
    async (days) => {
      const response = await seeded().send(
        `/api/messages?days=${days}`,
        await call()
      )
      expect(response.status).toBe(400)
    }
  )
})

describe("GET /api/dashboard", () => {
  /** Three visits: two days ago, 60 days ago and 200 days ago, past the 180 days a visit is kept in detail */
  function seeded() {
    const h = harness()
    h.db.raw.exec(`
      INSERT INTO visits (id, started_at, network, locale) VALUES
        ('${"a".repeat(36)}', '2026-12-07T12:00:00.000Z', 'consumer', 'ja'),
        ('${"b".repeat(36)}', '2026-10-10T12:00:00.000Z', 'consumer', 'ja'),
        ('${"c".repeat(36)}', '2026-05-23T12:00:00.000Z', 'consumer', 'ja');
      INSERT INTO events (visit_id, at, type, target, ms) VALUES
        ('${"a".repeat(36)}', '2026-12-07T12:00:05.000Z', 'download', 'ja', NULL);
    `)
    return h
  }

  it("sums up the last 30 days for the site", async () => {
    const response = await seeded().send("/api/dashboard", await call())
    expect(response.status).toBe(200)
    expect(read(response, ["Access-Control-Allow-Origin"])).toEqual({
      "Access-Control-Allow-Origin": SITE,
    })
    expect(await response.json()).toEqual({
      visits: 1,
      linked: 0,
      downloads: 1,
      messages: 0,
      reach: { works: 0, cases: 0, cv: 1 },
      networks: { company: 0, consumer: 1, unknown: 0 },
      companies: [],
      languages: [{ locale: "ja", visits: 1 }],
      cases: [],
    })
  })

  it("looks back as many days as asked, up to the 180 visits are kept for", async () => {
    const { send } = seeded()
    const visits = async (days: number) =>
      (
        (await (
          await send(`/api/dashboard?days=${days}`, await call())
        ).json()) as { visits: number }
      ).visits
    expect(await visits(1)).toBe(0)
    expect(await visits(90)).toBe(2)
    expect(await visits(180)).toBe(2)
  })

  it.each(["0", "181", "365", "1.5", "-1", "", "30x", "0030"])(
    "refuses days=%s",
    async (days) => {
      const response = await seeded().send(
        `/api/dashboard?days=${days}`,
        await call()
      )
      expect(response.status).toBe(400)
    }
  )

  it("answers the site's preflight, for reading only", async () => {
    const response = await harness().send("/api/dashboard", {
      method: "OPTIONS",
      headers: {
        Origin: SITE,
        "Access-Control-Request-Method": "GET",
        "Access-Control-Request-Headers": MARKER,
      },
    })
    expect(response.status).toBe(204)
    expect(read(response, ["Access-Control-Allow-Methods"])).toEqual({
      "Access-Control-Allow-Methods": "GET",
    })
  })

  it("shows nothing to a call without the admin header", async () => {
    const response = await seeded().send(
      "/api/dashboard",
      await call({ [MARKER]: null })
    )
    expect(response.status).toBe(403)
  })
})

/** A JSON PUT from the admin mode */
async function put(
  body: unknown,
  type = "application/json"
): Promise<RequestInit> {
  const init = await call({ "Content-Type": type })
  return { ...init, method: "PUT", body: JSON.stringify(body) }
}

describe("drafts", () => {
  /** A message every page has, and what the site publishes for it in Traditional Chinese */
  const KEY = "meta.title"
  const published = publishedText(KEY, "zh-TW") ?? ""

  it("saves a draft and answers with every draft, beside the text it replaces", async () => {
    const { send, db } = harness()
    const saved = await send(
      "/api/drafts",
      await put({ key: KEY, locale: "zh-TW", text: `${published} 草稿` })
    )
    expect(saved.status).toBe(200)
    const all = [
      {
        key: KEY,
        locale: "zh-TW",
        text: `${published} 草稿`,
        saved_at: NOW.toISOString(),
        published,
        stale: false,
      },
    ]
    expect(await saved.json()).toEqual(all)
    expect(
      read(saved, ["Access-Control-Allow-Origin", "Cache-Control"])
    ).toEqual({
      "Access-Control-Allow-Origin": SITE,
      "Cache-Control": "no-store",
    })
    expect(await (await send("/api/drafts", await call())).json()).toEqual(all)
    // The save names a sign-in D1 recorded
    expect(
      db.raw
        .prepare(
          "SELECT count(*) AS saves FROM draft_saves JOIN logins ON logins.token = draft_saves.login"
        )
        .get()
    ).toEqual({ saves: 1 })
  })

  it("drops the draft when the published text is put back", async () => {
    const { send, db } = harness()
    await send(
      "/api/drafts",
      await put({ key: KEY, locale: "zh-TW", text: "草稿" })
    )
    const back = await send(
      "/api/drafts",
      await put({ key: KEY, locale: "zh-TW", text: published })
    )
    expect(back.status).toBe(200)
    expect(await back.json()).toEqual([])
    expect(
      db.raw.prepare("SELECT text FROM draft_saves ORDER BY id").all()
    ).toEqual([{ text: "草稿" }, { text: null }])
  })

  it.each([
    ["a language the site does not publish", { locale: "ja" }, "locale"],
    ["a message it does not have", { key: "meta.nothing" }, "key"],
    ["a bidirectional control", { text: "標\u{202e}題" }, "control"],
    ["a placeholder the message lacks", { text: "{name}" }, "placeholders"],
  ])("refuses %s, and says why", async (_, change, refusal) => {
    const { send, db } = harness()
    const response = await send(
      "/api/drafts",
      await put({ key: KEY, locale: "zh-TW", text: "標題", ...change })
    )
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ refusal })
    expect(db.raw.prepare("SELECT * FROM drafts").all()).toEqual([])
    expect(db.raw.prepare("SELECT * FROM draft_saves").all()).toEqual([])
  })

  it.each([
    ["no text", { key: KEY, locale: "zh-TW" }, "application/json"],
    [
      "a text that is not text",
      { key: KEY, locale: "zh-TW", text: 7 },
      "application/json",
    ],
    [
      "a body that is not an object",
      [KEY, "zh-TW", "標題"],
      "application/json",
    ],
    ["a form", { key: KEY, locale: "zh-TW", text: "標題" }, "text/plain"],
  ])("refuses %s, with nothing to say", async (_, body, type) => {
    const { send, db } = harness()
    const response = await send("/api/drafts", await put(body, type))
    expect(response.status).toBe(400)
    expect(await response.text()).toBe("")
    expect(db.raw.prepare("SELECT * FROM draft_saves").all()).toEqual([])
  })

  it("answers the site's preflight for saving", async () => {
    const response = await harness().send("/api/drafts", {
      method: "OPTIONS",
      headers: {
        Origin: SITE,
        "Access-Control-Request-Method": "PUT",
        "Access-Control-Request-Headers": `${MARKER}, content-type`,
      },
    })
    expect(response.status).toBe(204)
    expect(read(response, ["Access-Control-Allow-Methods"])).toEqual({
      "Access-Control-Allow-Methods": "GET, PUT",
    })
  })

  it("saves nothing for a call without the admin header", async () => {
    const { send, db } = harness()
    const init = await put({ key: KEY, locale: "zh-TW", text: "草稿" })
    const headers = new Headers(init.headers)
    headers.delete(MARKER)
    expect((await send("/api/drafts", { ...init, headers })).status).toBe(403)
    expect(db.raw.prepare("SELECT * FROM draft_saves").all()).toEqual([])
  })
})

describe("publishing", () => {
  const TOKEN = "github_pat_t0ken"
  const PUBLISHING = {
    ...ENV,
    PUBLISH_REPOSITORY: "owner/site",
    PUBLISH_GITHUB_TOKEN: `${TOKEN}\n`,
  } satisfies Env
  const DISPATCHES =
    "https://api.github.com/repos/owner/site/actions/workflows/publish.yml/dispatches"
  const WORKFLOW = "https://github.com/owner/site/actions/workflows/publish.yml"
  const RUN = "https://github.com/owner/site/actions/runs/42"

  /** A Worker whose calls to GitHub `github` answers, with a draft saved unless `drafted` says not */
  async function publishing({
    github = async () => Response.json({ html_url: RUN }),
    env = PUBLISHING,
    drafted = true,
  }: {
    github?: () => Promise<Response>
    env?: Env
    drafted?: boolean
  } = {}) {
    const asked: { url: string; init: RequestInit }[] = []
    const made = harness(env, async (url, init) => {
      if (url === WEBHOOK) return new Response(null, { status: 204 })
      asked.push({ url, init })
      return github()
    })
    if (drafted) {
      await made.send(
        "/api/drafts",
        await put({ key: "meta.title", locale: "zh-TW", text: "草稿" })
      )
    }
    const press = async (change?: Change) =>
      made.send("/api/publish", { ...(await call(change)), method: "POST" })
    const look = async (change?: Change) =>
      made.send("/api/publish", await call(change))
    return { ...made, asked, press, look }
  }

  it("starts the publish workflow on main and answers with its run", async () => {
    const { press, asked } = await publishing()
    const response = await press()
    expect(response.status).toBe(202)
    expect(await response.json()).toEqual({ url: RUN })
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(SITE)
    expect(asked.map(({ url }) => url)).toEqual([DISPATCHES])
    const { method, headers, body } = asked[0]!.init
    expect(method).toBe("POST")
    expect(headers).toEqual({
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${TOKEN}`,
      "Content-Type": "application/json",
      "User-Agent": "meiou-admin",
      "X-GitHub-Api-Version": "2026-03-10",
    })
    expect(JSON.parse(String(body))).toEqual({ ref: "main" })
  })

  it.each([
    ["no body", () => new Response(null, { status: 204 })],
    ["no run", () => Response.json({})],
    [
      "a run somewhere else",
      () => Response.json({ html_url: "https://x.example/owner/site/" }),
    ],
  ])(
    "answers with the workflow's page when GitHub sends %s",
    async (_, answer) => {
      const { press } = await publishing({ github: async () => answer() })
      const response = await press()
      expect(response.status).toBe(202)
      expect(await response.json()).toEqual({ url: WORKFLOW })
    }
  )

  it("answers 502 when GitHub refuses, logging its status and never the token", async () => {
    const { press } = await publishing({
      github: async () => new Response("Bad credentials", { status: 401 }),
    })
    const response = await press()
    expect(response.status).toBe(502)
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(SITE)
    expect(logged()).toContain("401")
    expect(logged()).not.toContain(TOKEN)
  })

  it("answers 502 when GitHub cannot be reached", async () => {
    const { press } = await publishing({
      github: async () => {
        throw new TypeError(`could not send Bearer ${TOKEN}`)
      },
    })
    expect((await press()).status).toBe(502)
    expect(logged()).toContain("TypeError")
    expect(logged()).not.toContain(TOKEN)
  })

  it("starts nothing when there is no draft", async () => {
    const { press, asked } = await publishing({ drafted: false })
    const response = await press()
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ refusal: "nothing" })
    expect(asked).toEqual([])
  })

  it.each([
    ["PUBLISH_REPOSITORY", undefined],
    ["PUBLISH_REPOSITORY", "https://github.com/owner/site"],
    ["PUBLISH_GITHUB_TOKEN", undefined],
    ["PUBLISH_GITHUB_TOKEN", " "],
  ])("turns only publishing off with %s set to %s", async (name, value) => {
    const { press, look, send, asked } = await publishing({
      env: { ...PUBLISHING, [name]: value },
    })
    expect((await press()).status).toBe(503)
    expect((await look()).status).toBe(503)
    expect(asked).toEqual([])
    expect(logged()).toContain(name)
    expect((await send("/api/session", await call())).status).toBe(200)
  })

  it.each<[string, Change, number]>([
    ["without the admin header", { [MARKER]: null }, 403],
    ["from another origin", { Origin: "https://x.susx.workers.dev" }, 403],
    ["without Access's token", { [ASSERTION]: null }, 401],
  ])("asks GitHub nothing for a call %s", async (_, change, status) => {
    const { press, look, asked } = await publishing()
    expect((await press(change)).status).toBe(status)
    expect((await look(change)).status).toBe(status)
    expect(asked).toEqual([])
  })

  it("takes GET and POST, and nothing else", async () => {
    const { send, asked } = await publishing()
    const removal = { ...(await call()), method: "DELETE" }
    expect((await send("/api/publish", removal)).status).toBe(405)
    const preflight = await send("/api/publish", {
      method: "OPTIONS",
      headers: { Origin: SITE, "Access-Control-Request-Method": "POST" },
    })
    expect(preflight.status).toBe(204)
    expect(preflight.headers.get("Access-Control-Allow-Methods")).toBe(
      "GET, POST"
    )
    expect(asked).toEqual([])
  })

  const LATEST =
    "https://api.github.com/repos/owner/site/actions/workflows/publish.yml/runs?branch=main&per_page=1"

  /** GitHub listing one run of the workflow, as `run` describes it */
  const listing = (run: object) => async () =>
    Response.json({
      total_count: 1,
      workflow_runs: [{ html_url: RUN, ...run }],
    })

  it.each([
    ["queued", null, "running"],
    ["in_progress", null, "running"],
    ["completed", "success", "succeeded"],
    ["completed", "failure", "failed"],
    ["completed", "cancelled", "failed"],
  ])("reads a %s run concluded %s as %s", async (status, conclusion, state) => {
    const { look, asked } = await publishing({
      github: listing({ status, conclusion }),
    })
    const response = await look()
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ run: { url: RUN, state } })
    expect(asked.map(({ url }) => url)).toEqual([LATEST])
    expect(asked[0]!.init.method).toBe("GET")
    expect(asked[0]!.init.headers).toEqual({
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${TOKEN}`,
      "User-Agent": "meiou-admin",
      "X-GitHub-Api-Version": "2026-03-10",
    })
  })

  it("links a run listed somewhere else to the workflow's page", async () => {
    const { look } = await publishing({
      github: listing({ status: "queued", html_url: "https://x.example/" }),
    })
    expect(await (await look()).json()).toEqual({
      run: { url: WORKFLOW, state: "running" },
    })
  })

  it("says there is no run before the first publish", async () => {
    const { look } = await publishing({
      github: async () => Response.json({ total_count: 0, workflow_runs: [] }),
    })
    expect(await (await look()).json()).toEqual({ run: null })
  })

  it.each([
    ["refuses", () => new Response("Bad credentials", { status: 401 })],
    ["sends no list", () => Response.json({})],
    ["sends no JSON", () => new Response("<!doctype html>")],
    [
      "lists a run without a status",
      () => Response.json({ workflow_runs: [{}] }),
    ],
  ])(
    "answers 502 for the latest run when GitHub %s, never logging the token",
    async (_, answer) => {
      const { look } = await publishing({ github: async () => answer() })
      expect((await look()).status).toBe(502)
      expect(logged()).toContain("GitHub")
      expect(logged()).not.toContain(TOKEN)
    }
  )

  describe("pictures", () => {
    const SYNC =
      "https://api.github.com/repos/owner/site/actions/workflows/sync.yml"

    it.each(["stale", "fovea", "demo-3js-Gallery0"])(
      "starts the sync workflow on main for %s",
      async (target) => {
        const { send, asked } = await publishing({ drafted: false })
        const response = await send("/api/pictures", await post({ target }))
        expect(response.status).toBe(202)
        expect(await response.json()).toEqual({ url: RUN })
        expect(asked.map(({ url }) => url)).toEqual([`${SYNC}/dispatches`])
        expect(JSON.parse(String(asked[0]!.init.body))).toEqual({
          ref: "main",
          inputs: { target },
        })
      }
    )

    it.each<[string, unknown]>([
      ["nothing", {}],
      ["an empty name", { target: "" }],
      ["a flag", { target: "--all" }],
      ["two names", { target: "fovea yi-64" }],
      ["a name too long", { target: "x".repeat(101) }],
      ["not a name", { target: 7 }],
    ])("starts nothing when asked for %s", async (_, body) => {
      const { send, asked } = await publishing({ drafted: false })
      const response = await send("/api/pictures", await post(body))
      expect(response.status).toBe(400)
      expect(asked).toEqual([])
    })

    it("reads the sync workflow's latest run", async () => {
      const { send, asked } = await publishing({
        drafted: false,
        github: async () =>
          Response.json({
            total_count: 1,
            workflow_runs: [{ status: "in_progress", html_url: RUN }],
          }),
      })
      const response = await send("/api/pictures", await call())
      expect(await response.json()).toEqual({
        run: { url: RUN, state: "running" },
      })
      expect(asked.map(({ url }) => url)).toEqual([
        `${SYNC}/runs?branch=main&per_page=1`,
      ])
    })

    it("is off without the token, like publishing", async () => {
      const { send, asked } = await publishing({
        env: { ...PUBLISHING, PUBLISH_GITHUB_TOKEN: undefined },
      })
      const response = await send(
        "/api/pictures",
        await post({ target: "stale" })
      )
      expect(response.status).toBe(503)
      expect(asked).toEqual([])
    })
  })
})

describe("placements", () => {
  const stored = async (send: ReturnType<typeof harness>["send"]) =>
    (await send("/api/placements", await call())).json()

  it("saves where a project sits and answers with every choice", async () => {
    const { send } = harness()
    const saved = await send(
      "/api/placements",
      await put({ repo: "fovea", section: "practice" })
    )
    expect(saved.status).toBe(200)
    expect(await saved.json()).toEqual({ placements: { fovea: "practice" } })
    expect(read(saved, ["Access-Control-Allow-Origin"])).toEqual({
      "Access-Control-Allow-Origin": SITE,
    })
    await send("/api/placements", await put({ repo: "fovea", section: "work" }))
    expect(await stored(send)).toEqual({ placements: { fovea: "work" } })
  })

  it.each<[string, unknown]>([
    ["a repository the site does not list", { repo: "nope", section: "work" }],
    ["a section there is not", { repo: "fovea", section: "gallery" }],
    ["no section", { repo: "fovea" }],
    ["no repository", { section: "work" }],
    ["not an object", "fovea"],
  ])("saves nothing for %s", async (_, body) => {
    const { send } = harness()
    expect((await send("/api/placements", await put(body))).status).toBe(400)
    expect(await stored(send)).toEqual({ placements: {} })
  })

  it("saves nothing without Access's token", async () => {
    const { send, db } = harness()
    const init = await put({ repo: "fovea", section: "practice" })
    const headers = new Headers(init.headers)
    headers.delete(ASSERTION)
    const refused = await send("/api/placements", { ...init, headers })
    expect(refused.status).toBe(401)
    expect(
      db.raw.prepare("SELECT count(*) AS rows FROM placements").get()
    ).toEqual({ rows: 0 })
  })

  it("takes GET and PUT, and nothing else", async () => {
    const { send } = harness()
    const removal = { ...(await call()), method: "DELETE" }
    expect((await send("/api/placements", removal)).status).toBe(405)
  })
})
