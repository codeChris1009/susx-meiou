/**
 * meiou-admin's API (admin/src/app.ts) as the admin mode calls it. Every call carries Access's cookie for meiou-admin
 * (credentials: include) and the marker header the Worker asks for, and every answer is checked before use: the shapes
 * below mirror admin/src/store.ts, and a body that does not match is a failure, not a page that breaks.
 */
import { isSection, type Section } from "@/features/projects/placement"
import { site } from "@/site"

import { RETURNING, withSwitch } from "./flag"

/** Whether a value is a `T`; a record of these describes a JSON object */
type Check<T> = (value: unknown) => value is T
type Checked<C> = C extends Check<infer T> ? T : never

const text: Check<string> = (value): value is string =>
  typeof value === "string"
const count: Check<number> = (value): value is number =>
  Number.isSafeInteger(value)
const maybe =
  <T>(check: Check<T>): Check<T | null> =>
  (value): value is T | null =>
    value === null || check(value)
const listOf =
  <T>(check: Check<T>): Check<readonly T[]> =>
  (value): value is readonly T[] =>
    Array.isArray(value) && value.every(check)
const record =
  <S extends Record<string, Check<unknown>>>(
    fields: S
  ): Check<{ readonly [K in keyof S]: Checked<S[K]> }> =>
  (value): value is { readonly [K in keyof S]: Checked<S[K]> } =>
    typeof value === "object" &&
    value !== null &&
    Object.entries(fields).every(([key, check]) =>
      check((value as Record<string, unknown>)[key])
    )

const isLink = record({
  code: text,
  label: text,
  created_at: text,
  first_opened_at: maybe(text),
  visits: count,
  /** The organizations of the company networks it brought, joined by SQLite's group_concat */
  companies: maybe(text),
})
const isEvent = record({
  at: text,
  type: text,
  target: maybe(text),
  ms: maybe(count),
})
const isVisit = record({
  started_at: text,
  organization: maybe(text),
  network: text,
  country: maybe(text),
  locale: maybe(text),
  events: listOf(isEvent),
})
const isMessage = record({
  id: count,
  received_at: text,
  name: text,
  email: text,
  company: maybe(text),
  body: text,
  locale: maybe(text),
})
const isNewLink = record({ code: text, url: text })
/** The page on GitHub where a run can be followed */
const isStarted = record({ url: text })
const STATES = ["running", "succeeded", "failed"] as const
const isState: Check<(typeof STATES)[number]> = (
  value
): value is (typeof STATES)[number] => STATES.some((state) => state === value)
/** A workflow's latest run (Run in admin/src/workflows.ts); null before the first */
const isLatest = record({ run: maybe(record({ url: text, state: isState })) })
const mapOf =
  <T>(check: Check<T>): Check<Readonly<Record<string, T>>> =>
  (value): value is Readonly<Record<string, T>> =>
    typeof value === "object" &&
    value !== null &&
    Object.values(value).every(check)
const isPlaced = record({ placements: mapOf(isSection) })
const isDashboard = record({
  visits: count,
  linked: count,
  downloads: count,
  messages: count,
  reach: record({ works: count, cases: count, cv: count }),
  networks: record({ company: count, consumer: count, unknown: count }),
  companies: listOf(record({ organization: text, visits: count })),
  languages: listOf(record({ locale: maybe(text), visits: count })),
  cases: listOf(
    record({
      slug: text,
      views: count,
      median_ms: maybe(count),
      presents: count,
    })
  ),
})
const isSession = record({
  admin: (value): value is true => value === true,
})
const isDraft = record({
  key: text,
  locale: text,
  text,
  saved_at: text,
  /** The text the site publishes for the key now; null once the key is gone from the site */
  published: maybe(text),
  /** Whether the published text changed after the draft began, which stops the publishing */
  stale: (value): value is boolean => typeof value === "boolean",
})
/** Why meiou-admin turned a draft down (Refusal in admin/src/drafts.ts) */
const isRefusal = record({ refusal: text })

export type Link = Checked<typeof isLink>
export type Visit = Checked<typeof isVisit>
export type Event = Checked<typeof isEvent>
export type Message = Checked<typeof isMessage>
export type NewLink = Checked<typeof isNewLink>
export type Dashboard = Checked<typeof isDashboard>
export type Draft = Checked<typeof isDraft>
export type Run = NonNullable<Checked<typeof isLatest>["run"]>

/**
 * Why a call came back empty-handed: no answer the page may read (offline, or Access turned the call away before the
 * Worker saw it, which is how an expired or missing sign-in looks from here), an answer with an error status, a draft
 * or publish the Worker turned down and why, or a body in a shape this page does not know
 */
export type Failure =
  | { readonly kind: "network" }
  | { readonly kind: "status"; readonly status: number }
  | { readonly kind: "refused"; readonly refusal: string }
  | { readonly kind: "shape" }

export type Result<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly failure: Failure }

/** The longest label meiou-admin takes for a new tracking link (LABEL_LENGTH in admin/src/app.ts) */
export const LABEL_LENGTH = 100

/** The header the Worker requires on every call (MARKER in admin/src/app.ts) */
const MARKER = "x-meiou-admin"

async function call<T>(
  path: string,
  check: Check<T>,
  init: { method?: "GET" | "POST" | "PUT"; json?: unknown } = {}
): Promise<Result<T>> {
  let response: Response
  try {
    response = await fetch(`${site.admin}${path}`, {
      method: init.method ?? "GET",
      credentials: "include",
      // Access answers a call without a valid session with a redirect to its sign-in page; a call never follows it
      redirect: "error",
      headers: {
        [MARKER]: "1",
        ...(init.json === undefined
          ? {}
          : { "Content-Type": "application/json" }),
      },
      body: init.json === undefined ? undefined : JSON.stringify(init.json),
    })
  } catch {
    return { ok: false, failure: { kind: "network" } }
  }
  if (!response.ok) {
    // A draft or publish turned down answers 400 with a reason; any other 400 has an empty body
    const reason: unknown =
      response.status === 400
        ? await response.json().catch(() => undefined)
        : undefined
    return {
      ok: false,
      failure: isRefusal(reason)
        ? { kind: "refused", refusal: reason.refusal }
        : { kind: "status", status: response.status },
    }
  }
  const body: unknown = await response.json().catch(() => undefined)
  return check(body)
    ? { ok: true, data: body }
    : { ok: false, failure: { kind: "shape" } }
}

/** Whether Alan's Access session holds */
export const session = () => call("/api/session", isSession)

/** Every tracking link, newest first */
export const links = () => call("/api/links", listOf(isLink))

/** A new tracking link with `label`, and the address to send */
export const createLink = (label: string) =>
  call("/api/links", isNewLink, { method: "POST", json: { label } })

/** The visits a link brought, oldest first, each with its events */
export const visits = (code: string) =>
  call(`/api/links/${encodeURIComponent(code)}`, listOf(isVisit))

/** Contact messages from the last `days` days, newest first */
export const messages = (days: number) =>
  call(`/api/messages?days=${days}`, listOf(isMessage))

/** The dashboard's figures over the last `days` days (docs/cv-site-design.md §14) */
export const dashboard = (days: number) =>
  call(`/api/dashboard?days=${days}`, isDashboard)

/** Every draft of the site's text, the latest saved first, each with the text it would replace */
export const drafts = () => call("/api/drafts", listOf(isDraft))

/**
 * Saves `text` as the draft of `key` in `locale`, and answers with every draft. The published text itself drops the
 * draft, which is how a draft goes back to the original: the API has no other way to remove one
 */
export const saveDraft = (key: string, locale: string, text: string) =>
  call("/api/drafts", listOf(isDraft), {
    method: "PUT",
    json: { key, locale, text },
  })

/** Starts the publish of every saved draft, which GitHub Actions carries out */
export const publishDrafts = () =>
  call("/api/publish", isStarted, { method: "POST" })

/** How the latest publish stands, whoever started it */
export const latestPublish = () => call("/api/publish", isLatest)

/** Takes pictures of the sites again: "stale" ones, or the repository named, which GitHub Actions carries out */
export const takePictures = (target: string) =>
  call("/api/pictures", isStarted, { method: "POST", json: { target } })

/** How the latest run that takes pictures stands, the weekly ones included */
export const latestPictures = () => call("/api/pictures", isLatest)

/** Which list, Works or Practice, each project Alan has placed sits in */
export const placements = () => call("/api/placements", isPlaced)

/** Puts a project in a list, and answers with every choice */
export const place = (repo: string, section: Section) =>
  call("/api/placements", isPlaced, {
    method: "PUT",
    json: { repo, section },
  })

/**
 * Where the sign-in link goes: meiou-admin's /login, which comes back to `href` with `?admin=back`. It takes the way
 * back as a path on the site (`back` in admin/src/app.ts) and sends anything else to the front page
 */
export function signInUrl(href: string): string {
  const back = new URL(withSwitch(href, RETURNING))
  const next = `${back.pathname}${back.search}${back.hash}`
  return `${site.admin}/login?next=${encodeURIComponent(next)}`
}

/** Access's own sign-out for meiou-admin, which ends the session there */
export const SIGN_OUT = `${site.admin}/cdn-cgi/access/logout`

/** The address a tracking link sends people to (the API's SITE and the Worker's `url` build the same) */
export const trackingUrl = (code: string) => `${site.url}/?r=${code}`
