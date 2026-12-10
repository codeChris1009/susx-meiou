/**
 * meiou-admin: the API behind the portfolio's admin mode (docs/cv-site-design.md §7, setup in admin/README.md).
 *
 * - `GET /login?next=<path>`: the page the admin mode sends Alan to; Access signs him in on the way, and the Worker
 *   sends him back to `next`, which must be a page of the site (no open redirect)
 * - `GET /api/session`: `{"admin": true}` when Access's token is Alan's; the admin mode asks it before showing itself
 * - `GET /api/links`, `POST /api/links` (`{"label": "..."}`), `GET /api/links/<code>`: the tracking links, a new one,
 *   and the visits one brought
 * - `GET /api/messages?days=<1-365>`: contact messages from the last `days` days (default 30)
 * - `GET /api/dashboard?days=<1-180>`: the dashboard's figures over the last `days` days (default 30)
 * - `GET /api/drafts`: the drafts of the site's text, each beside what it replaces; `PUT /api/drafts`
 *   (`{"key": "...", "locale": "...", "text": "..."}`) saves one, or drops it when the text is the published one, and
 *   answers with all of them, or 400 with `{"refusal": "..."}` (drafts.ts says why)
 * - `POST /api/publish`: starts the publish workflow on the drafts and answers 202 with `{"url": "..."}`, the run to
 *   follow (workflows.ts), or 400 `{"refusal": "nothing"}` with no draft. `GET /api/publish`: the workflow's latest run,
 *   `{"run": {"url": "...", "state": "running" | "succeeded" | "failed"}}`, or `{"run": null}` before the first
 * - `POST /api/pictures` (`{"target": "stale" | "<repository>"}`): starts the sync workflow to take pictures of the
 *   sites again, and answers 202 with the run. `GET /api/pictures`: that workflow's latest run, the weekly ones included
 * - `GET /api/placements`: which section, Works or Practice, Alan has put each project in; `PUT /api/placements`
 *   (`{"repo": "...", "section": "work" | "practice"}`) saves one and answers with all of them, or 400 for a project
 *   the site does not list
 *
 * The publish and picture paths answer 502 when GitHub does not, and 503 until the two settings are in place
 *
 * The first request with each Access token, on any path, records the sign-in in D1 and sends a Discord notice, so a
 * session Alan did not start shows at once even if it never opens `/login`. While D1 cannot record it, nothing past
 * Access's check is served
 *
 * Calls to `/api/` must come from the site's origin and carry `x-meiou-admin: 1`: a cross-origin request with that
 * header needs a preflight, which the Worker answers for the site alone (Access passes preflights through). workers.dev
 * is on the Public Suffix List, so every Worker under susx.workers.dev is the same site to the browser, and SameSite
 * cookies alone cannot tell them apart
 */
import { authenticate, type Keys, type Verdict } from "./access"
import { configure, type Config, type Env } from "./config"
import { drafts, saveDraft, type Change } from "./drafts"
import { edgeOf, type Edge } from "./edge"
import { announce, loginNotice, type Post } from "./notify"
import { placements, placingOf } from "./placements"
import {
  createLink,
  dashboard,
  draftRows,
  firstSeen,
  links,
  messages,
  visits,
  writePlacement,
} from "./store"
import { latestRun, startRun, type Workflow } from "./workflows"

/** The header every API call carries */
export const MARKER = "x-meiou-admin"

/** What the runtime hands a fetch handler beside the request */
export interface Context {
  waitUntil(promise: Promise<unknown>): void
}

/** A request as Cloudflare delivers it, with where its edge places the sender */
export type Incoming = Request & { readonly cf?: Edge }

/** What the Worker reaches beyond itself, so tests can stand in for Access's keys, Discord, GitHub and the clock */
export interface Dependencies {
  readonly keys: Keys
  readonly post: Post
  readonly now?: () => Date
}

/** The longest label a link takes, in characters */
export const LABEL_LENGTH = 100

/** How far back a `?days=` may reach, and what its absence means */
interface Period {
  readonly fallback: number
  readonly most: number
}

/** How far back the messages panel may look: the retention job deletes messages after 365 days */
const MESSAGE_DAYS: Period = { fallback: 30, most: 365 }

/** How far back the dashboard may look: meiou-api keeps a visit's details for 180 days, then only monthly totals */
const DASHBOARD_DAYS: Period = { fallback: 30, most: 180 }

const DAY_MS = 24 * 60 * 60 * 1000

/** A path under /api/links/ naming one link: the characters codes are made of, 6 to 12 of them */
const LINK_PATH = /^\/api\/links\/([a-z\d]{6,12})$/

/** On every response: nothing cached, nothing sniffed or rendered, and a different answer per `Origin` */
const GUARDS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  Vary: "Origin",
}

export function createWorker({
  keys,
  post,
  now = () => new Date(),
}: Dependencies) {
  /** Alan's verdict once his sign-in is recorded, with Discord told on its first request; 503 if D1 fails */
  async function admit(
    request: Incoming,
    config: Config,
    context: Context
  ): Promise<Verdict | "unrecorded"> {
    const verdict = await authenticate(request, config, keys)
    if (verdict.kind !== "admin") return verdict
    const edge = edgeOf(request.cf)
    try {
      if (await firstSeen(config.db, verdict.token, edge, now())) {
        context.waitUntil(announce(post, config.webhook, loginNotice(edge)))
      }
    } catch (error) {
      console.error(
        `the sign-in could not be recorded (${error instanceof Error ? error.message : typeof error}); nothing is served`
      )
      return "unrecorded"
    }
    return verdict
  }

  return {
    async fetch(
      request: Incoming,
      env: Env,
      context: Context
    ): Promise<Response> {
      const settings = configure(env)
      if (settings.kind === "incomplete") {
        console.error(
          `meiou-admin serves nothing until these settings are set: ${settings.names.join(", ")}`
        )
        return reply(503)
      }
      const { config } = settings
      const url = new URL(request.url)
      if (url.pathname === "/login") {
        if (request.method !== "GET") return reply(405)
        const verdict = await admit(request, config, context)
        if (verdict === "unrecorded") return reply(503)
        if (verdict.kind !== "admin") return refuse(verdict, url)
        return reply(303, {
          Location: back(url.searchParams.get("next"), config.site),
        })
      }
      if (url.pathname.startsWith("/api/")) {
        const gate = (r: Incoming) => admit(r, config, context)
        return api(request, url, config, gate, { post, now })
      }
      return reply(404)
    },
  }
}

/** The paths that run a workflow, and which */
const WORKFLOWS: Readonly<Record<string, Workflow | undefined>> = {
  "/api/publish": "publish.yml",
  "/api/pictures": "sync.yml",
}

/** The API routes: which methods each path takes */
function route(pathname: string): readonly string[] | null {
  if (
    pathname === "/api/session" ||
    pathname === "/api/messages" ||
    pathname === "/api/dashboard"
  ) {
    return ["GET"]
  }
  if (pathname === "/api/links") return ["GET", "POST"]
  if (LINK_PATH.test(pathname)) return ["GET"]
  if (pathname === "/api/drafts" || pathname === "/api/placements") {
    return ["GET", "PUT"]
  }
  if (pathname === "/api/publish" || pathname === "/api/pictures") {
    return ["GET", "POST"]
  }
  return null
}

async function api(
  request: Incoming,
  url: URL,
  config: Config,
  admit: (request: Incoming) => Promise<Verdict | "unrecorded">,
  { post, now }: { post: Post; now: () => Date }
): Promise<Response> {
  // Another origin gets no CORS headers, so its scripts cannot read even the refusal
  if (request.headers.get("Origin") !== config.site) return reply(403)
  const cors = {
    "Access-Control-Allow-Origin": config.site,
    "Access-Control-Allow-Credentials": "true",
  }
  const methods = route(url.pathname)
  if (!methods) return reply(404, cors)
  if (request.method === "OPTIONS") {
    return reply(204, {
      ...cors,
      "Access-Control-Allow-Methods": methods.join(", "),
      "Access-Control-Allow-Headers": `${MARKER}, Content-Type`,
    })
  }
  if (!methods.includes(request.method)) return reply(405, cors)
  if (request.headers.get(MARKER) !== "1") return reply(403, cors)
  const verdict = await admit(request)
  if (verdict === "unrecorded") return reply(503, cors)
  if (verdict.kind !== "admin") return refuse(verdict, url, cors)

  const json = (body: unknown, status = 200) =>
    Response.json(body, { status, headers: { ...GUARDS, ...cors } })
  const { db } = config
  if (url.pathname === "/api/session") return json({ admin: true })
  const days = url.searchParams.get("days")
  if (url.pathname === "/api/messages") {
    const since = sinceOf(days, MESSAGE_DAYS, now())
    return since ? json(await messages(db, since)) : reply(400, cors)
  }
  if (url.pathname === "/api/dashboard") {
    const since = sinceOf(days, DASHBOARD_DAYS, now())
    return since ? json(await dashboard(db, since)) : reply(400, cors)
  }
  if (url.pathname === "/api/links") {
    if (request.method === "GET") return json(await links(db))
    const label = labelOf(await jsonOf(request))
    if (label === null) return reply(400, cors)
    const code = await createLink(db, label)
    if (code === null) return reply(503, cors)
    return json({ code, url: `${config.site}/?r=${code}` }, 201)
  }
  if (url.pathname === "/api/drafts") {
    if (request.method === "GET") return json(await drafts(db))
    const change = changeOf(await jsonOf(request))
    if (change === null) return reply(400, cors)
    const refusal = await saveDraft(db, change, verdict.token, now())
    return refusal ? json({ refusal }, 400) : json(await drafts(db))
  }
  if (url.pathname === "/api/placements") {
    if (request.method === "PUT") {
      const placing = placingOf(await jsonOf(request))
      if (placing === null) return reply(400, cors)
      await writePlacement(db, placing.repo, placing.section, now())
    }
    return json(await placements(db))
  }
  const workflow = WORKFLOWS[url.pathname]
  if (workflow) {
    if (!config.actions) {
      console.error(
        "workflows are off until PUBLISH_REPOSITORY and PUBLISH_GITHUB_TOKEN are set"
      )
      return reply(503, cors)
    }
    if (request.method === "GET") {
      const latest = await latestRun(post, config.actions, workflow)
      return latest ? json(latest) : reply(502, cors)
    }
    let inputs: Record<string, string> | undefined
    if (workflow === "sync.yml") {
      const target = targetOf(await jsonOf(request))
      if (target === null) return reply(400, cors)
      inputs = { target }
    } else if ((await draftRows(db)).length === 0) {
      return json({ refusal: "nothing" }, 400)
    }
    const run = await startRun(post, config.actions, workflow, inputs)
    return run ? json({ url: run }, 202) : reply(502, cors)
  }
  const code = LINK_PATH.exec(url.pathname)?.[1] ?? ""
  const found = await visits(db, code)
  return found === null ? reply(404, cors) : json(found)
}

/**
 * When the last `?days=` days began: absent for the period's default, else a whole number of days from 1 to its most;
 * null for anything else
 */
function sinceOf(value: string | null, period: Period, now: Date): Date | null {
  if (value !== null && !/^\d{1,3}$/.test(value)) return null
  const days = value === null ? period.fallback : Number(value)
  return days >= 1 && days <= period.most
    ? new Date(now.getTime() - days * DAY_MS)
    : null
}

/** The body of a request that says it sends JSON, parsed; null for any other body */
async function jsonOf(request: Request): Promise<unknown> {
  const type = request.headers.get("Content-Type") ?? ""
  if (type.split(";")[0].trim().toLowerCase() !== "application/json") {
    return null
  }
  try {
    return await request.json()
  } catch {
    return null
  }
}

/** The label of a new link: `{"label": "..."}`, trimmed, 1 to `LABEL_LENGTH` characters; null for anything else */
function labelOf(body: unknown): string | null {
  if (typeof body !== "object" || body === null || !("label" in body)) {
    return null
  }
  const { label } = body
  if (typeof label !== "string") return null
  const trimmed = label.trim()
  const length = Array.from(trimmed).length
  return length >= 1 && length <= LABEL_LENGTH ? trimmed : null
}

/** A change to a draft: `{"key": "...", "locale": "...", "text": "..."}`, each a string; null for anything else */
function changeOf(body: unknown): Change | null {
  if (
    typeof body !== "object" ||
    body === null ||
    !("key" in body && "locale" in body && "text" in body)
  ) {
    return null
  }
  const { key, locale, text } = body
  return typeof key === "string" &&
    typeof locale === "string" &&
    typeof text === "string"
    ? { key, locale, text }
    : null
}

/** "stale" or a repository's name, which sync.yml hands to `pnpm shots`: never anything that reads as a flag */
const TARGET = /^(?!-)[\w.-]{1,100}$/

/** Which pictures to take again: `{"target": "..."}`; null for anything else */
function targetOf(body: unknown): string | null {
  if (typeof body !== "object" || body === null || !("target" in body)) {
    return null
  }
  const { target } = body
  return typeof target === "string" && TARGET.test(target) ? target : null
}

/** Where Alan goes after signing in: `next` when it is a page of the site, else the front page in admin mode */
function back(next: string | null, site: string): string {
  const target = next?.startsWith("/") ? URL.parse(next, site) : null
  return target?.origin === site ? target.href : `${site}/?admin`
}

function refuse(
  verdict: Exclude<Verdict, { kind: "admin" }>,
  url: URL,
  headers: Record<string, string> = {}
): Response {
  console.warn(`${url.pathname} refused: ${verdict.reason}`)
  return reply(verdict.kind === "anonymous" ? 401 : 403, headers)
}

function reply(status: number, headers: Record<string, string> = {}) {
  return new Response(null, { status, headers: { ...GUARDS, ...headers } })
}
