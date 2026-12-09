/**
 * meiou-admin: the API behind the portfolio's admin mode (docs/cv-site-design.md §7, setup in admin/README.md).
 *
 * - `GET /login?next=<path>`: the page the admin mode sends Alan to; Access signs him in on the way, the Worker sends
 *   a Discord notice and sends him back to `next`, which must be a page of the site (no open redirect)
 * - `GET /api/session`: `{"admin": true}` when Access's token is Alan's; the admin mode asks it before showing itself
 *
 * Calls to `/api/` must come from the site's origin and carry `x-meiou-admin: 1`: a cross-origin request with that
 * header needs a preflight, which the Worker answers for the site alone (Access passes preflights through). workers.dev
 * is on the Public Suffix List, so every Worker under susx.workers.dev is the same site to the browser, and SameSite
 * cookies alone cannot tell them apart
 */
import { authenticate, type Keys, type Verdict } from "./access"
import { configure, type Config, type Env } from "./config"
import { announce, loginNotice, type Edge, type Post } from "./notify"

/** The header every API call carries */
export const MARKER = "x-meiou-admin"

/** What the runtime hands a fetch handler beside the request */
export interface Context {
  waitUntil(promise: Promise<unknown>): void
}

/** A request as Cloudflare delivers it, with where its edge places the sender */
export type Incoming = Request & { readonly cf?: Edge }

/** What the Worker reaches beyond itself, so tests can stand in for Access's keys and Discord */
export interface Dependencies {
  readonly keys: Keys
  readonly post: Post
}

/** On every response: nothing cached, nothing sniffed or rendered, and a different answer per `Origin` */
const GUARDS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  Vary: "Origin",
}

export function createWorker({ keys, post }: Dependencies) {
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
        const verdict = await authenticate(request, config, keys)
        if (verdict.kind !== "admin") return refuse(verdict, url)
        context.waitUntil(
          announce(post, config.webhook, loginNotice(request.cf ?? {}))
        )
        return reply(303, {
          Location: back(url.searchParams.get("next"), config.site),
        })
      }
      if (url.pathname.startsWith("/api/")) {
        return api(request, url, config, keys)
      }
      return reply(404)
    },
  }
}

async function api(
  request: Request,
  url: URL,
  config: Config,
  keys: Keys
): Promise<Response> {
  // Another origin gets no CORS headers, so its scripts cannot read even the refusal
  if (request.headers.get("Origin") !== config.site) return reply(403)
  const cors = {
    "Access-Control-Allow-Origin": config.site,
    "Access-Control-Allow-Credentials": "true",
  }
  if (url.pathname !== "/api/session") return reply(404, cors)
  if (request.method === "OPTIONS") {
    return reply(204, {
      ...cors,
      "Access-Control-Allow-Methods": "GET",
      "Access-Control-Allow-Headers": MARKER,
    })
  }
  if (request.method !== "GET") return reply(405, cors)
  if (request.headers.get(MARKER) !== "1") return reply(403, cors)
  const verdict = await authenticate(request, config, keys)
  if (verdict.kind !== "admin") return refuse(verdict, url, cors)
  return Response.json({ admin: true }, { headers: { ...GUARDS, ...cors } })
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
