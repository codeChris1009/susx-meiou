/**
 * What the admin API reads and writes in D1, the database meiou-api also uses (schema in api/migrations). Every value
 * is a bound parameter, and the API reaches no table or statement beyond the ones below: it cannot run other SQL, and
 * the one row it deletes is a draft put back to the published text (docs/cv-site-design.md §7)
 */
import type { Section } from "../../src/features/projects/placement"
import type { Edge } from "./edge"
import { sha256 } from "./hash"

/** A value D1 binds to a `?` placeholder */
export type Param = string | number | null

/** The part of D1's statement API this Worker uses; a SQLite stand-in in tests */
export interface Statement {
  bind(...values: Param[]): Statement
  all<T>(): Promise<{ results: T[] }>
  first<T>(): Promise<T | null>
}

/** The part of a D1 binding this Worker uses */
export interface Database {
  prepare(sql: string): Statement
  /** Runs the statements in order as one transaction: all of them take effect, or none does */
  batch(statements: Statement[]): Promise<unknown>
}

/**
 * Records a sign-in the first time a token is seen: true then, false for each later request with it. Only the token's
 * SHA-256 is kept
 */
export async function firstSeen(
  db: Database,
  token: string,
  edge: Edge,
  at: Date
): Promise<boolean> {
  const row = await db
    .prepare(
      `INSERT INTO logins (token, at, organization, country) VALUES (?, ?, ?, ?)
       ON CONFLICT (token) DO NOTHING RETURNING token`
    )
    .bind(
      await sha256(token),
      at.toISOString(),
      edge.asOrganization ?? null,
      edge.country ?? null
    )
    .first()
  return row !== null
}

/** A tracking link with how many visits it brought and the companies they came from */
export interface Link {
  readonly code: string
  readonly label: string
  readonly created_at: string
  readonly first_opened_at: string | null
  readonly visits: number
  readonly companies: string | null
}

/** Every link, newest first */
export async function links(db: Database): Promise<Link[]> {
  const { results } = await db
    .prepare(
      `SELECT l.code, l.label, l.created_at, l.first_opened_at,
              count(v.id) AS visits,
              group_concat(DISTINCT CASE WHEN v.network = 'company' THEN v.organization END) AS companies
       FROM links l LEFT JOIN visits v ON v.link_id = l.id
       GROUP BY l.id ORDER BY l.created_at DESC, l.id DESC`
    )
    .all<Link>()
  return results
}

/** One visit a link brought, with what the visitor did in order */
export interface Visit {
  readonly started_at: string
  readonly organization: string | null
  readonly network: string
  readonly country: string | null
  readonly locale: string | null
  readonly events: readonly Event[]
}

export interface Event {
  readonly at: string
  readonly type: string
  readonly target: string | null
  readonly ms: number | null
}

/** The visits a link brought, oldest first; null when no link has `code` */
export async function visits(
  db: Database,
  code: string
): Promise<Visit[] | null> {
  const link = await db
    .prepare("SELECT id FROM links WHERE code = ?")
    .bind(code)
    .first<{ id: number }>()
  if (!link) return null
  const { results } = await db
    .prepare(
      `SELECT v.id, v.started_at, v.organization, v.network, v.country, v.locale,
              e.at, e.type, e.target, e.ms
       FROM visits v LEFT JOIN events e ON e.visit_id = v.id
       WHERE v.link_id = ?
       ORDER BY v.started_at, v.id, e.at, e.id`
    )
    .bind(link.id)
    .all<VisitEventRow>()
  const byVisit = new Map<string, Visit & { events: Event[] }>()
  for (const row of results) {
    let visit = byVisit.get(row.id)
    if (!visit) {
      visit = {
        started_at: row.started_at,
        organization: row.organization,
        network: row.network,
        country: row.country,
        locale: row.locale,
        events: [],
      }
      byVisit.set(row.id, visit)
    }
    if (row.type !== null && row.at !== null) {
      visit.events.push({
        at: row.at,
        type: row.type,
        target: row.target,
        ms: row.ms,
      })
    }
  }
  return [...byVisit.values()]
}

interface VisitEventRow {
  readonly id: string
  readonly started_at: string
  readonly organization: string | null
  readonly network: string
  readonly country: string | null
  readonly locale: string | null
  readonly at: string | null
  readonly type: string | null
  readonly target: string | null
  readonly ms: number | null
}

/** Lowercase letters and digits without the ones read alike (i, l, o, 0, 1) */
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"

/** Six of them give about 887 million codes, within the 6 to 12 characters the links table and the beacon accept */
const CODE_LENGTH = 6

/** How many fresh codes to try before giving up, should each one already be taken */
const ATTEMPTS = 3

/** Makes a link labelled `label` and returns its code; null if every code tried was taken */
export async function createLink(
  db: Database,
  label: string,
  random: (bytes: Uint8Array<ArrayBuffer>) => void = (bytes) =>
    crypto.getRandomValues(bytes)
): Promise<string | null> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const code = newCode(random)
    const row = await db
      .prepare(
        `INSERT INTO links (code, label) VALUES (?, ?)
         ON CONFLICT (code) DO NOTHING RETURNING code`
      )
      .bind(code, label)
      .first<{ code: string }>()
    if (row) return row.code
  }
  return null
}

/** A code drawn without modulo bias: bytes at or above the largest multiple of the alphabet's size are drawn again */
function newCode(random: (bytes: Uint8Array<ArrayBuffer>) => void): string {
  const limit = 256 - (256 % ALPHABET.length)
  let code = ""
  const byte = new Uint8Array(1)
  while (code.length < CODE_LENGTH) {
    random(byte)
    if (byte[0] < limit) code += ALPHABET[byte[0] % ALPHABET.length]
  }
  return code
}

/** A message from the contact form */
export interface Message {
  readonly id: number
  readonly received_at: string
  readonly name: string
  readonly email: string
  readonly company: string | null
  readonly body: string
  readonly locale: string | null
}

/** Messages received since `since`, newest first */
export async function messages(db: Database, since: Date): Promise<Message[]> {
  const { results } = await db
    .prepare(
      `SELECT id, received_at, name, email, company, body, locale FROM messages
       WHERE received_at >= ? ORDER BY received_at DESC, id DESC`
    )
    .bind(since.toISOString())
    .all<Message>()
  return results
}

/**
 * The dashboard (docs/cv-site-design.md §14) over the visits that started since a moment. `reach` counts the visits
 * that opened a work in the gallery, opened a case page, and downloaded the CV: each a share of every visit, not the
 * steps of a funnel, since the CV can be downloaded from the first screen and a case page opened straight from a link
 */
export interface Dashboard {
  readonly visits: number
  /** Visits a tracking link brought */
  readonly linked: number
  /** Times the CV was downloaded during these visits */
  readonly downloads: number
  /** Contact messages received in the same time; they are not tied to visits (§7) */
  readonly messages: number
  readonly reach: {
    readonly works: number
    readonly cases: number
    readonly cv: number
  }
  readonly networks: {
    readonly company: number
    readonly consumer: number
    readonly unknown: number
  }
  /** Visits from each company network, most first */
  readonly companies: readonly Company[]
  /** Visits by the browser's language, most first; `locale` is null when the page sent none */
  readonly languages: readonly Language[]
  /** Each case study's figures, the most viewed first */
  readonly cases: readonly CaseFigures[]
}

export interface Company {
  readonly organization: string
  readonly visits: number
}

export interface Language {
  readonly locale: string | null
  readonly visits: number
}

export interface CaseFigures {
  /** The case's slug, or `overview` for the overview deck, which only present mode shows */
  readonly slug: string
  /** Times its page was opened */
  readonly views: number
  /** The median time its page stayed open, in milliseconds; null until a visitor has left it */
  readonly median_ms: number | null
  /** Times present mode started on its deck */
  readonly presents: number
}

/**
 * Counts over the visits and their events, in one pass. A case page's events carry `case/<slug>` and a gallery work's
 * its id (docs/cv-site-design.md §14), so the prefix tells them apart
 */
const TOTALS = `
SELECT count(DISTINCT v.id) AS visits,
       count(DISTINCT CASE WHEN v.link_id IS NOT NULL THEN v.id END) AS linked,
       count(CASE WHEN e.type = 'download' THEN 1 END) AS downloads,
       count(DISTINCT CASE WHEN e.type = 'view' AND substr(e.target, 1, 5) <> 'case/' THEN v.id END) AS works,
       count(DISTINCT CASE WHEN e.type = 'view' AND substr(e.target, 1, 5) = 'case/' THEN v.id END) AS cases,
       count(DISTINCT CASE WHEN e.type = 'download' THEN v.id END) AS cv,
       count(DISTINCT CASE WHEN v.network = 'company' THEN v.id END) AS company,
       count(DISTINCT CASE WHEN v.network = 'consumer' THEN v.id END) AS consumer,
       count(DISTINCT CASE WHEN v.network = 'unknown' THEN v.id END) AS unknown
FROM visits v LEFT JOIN events e ON e.visit_id = v.id
WHERE v.started_at >= ?`

interface Totals {
  readonly visits: number
  readonly linked: number
  readonly downloads: number
  readonly works: number
  readonly cases: number
  readonly cv: number
  readonly company: number
  readonly consumer: number
  readonly unknown: number
}

const COMPANIES = `
SELECT organization, count(*) AS visits FROM visits
WHERE started_at >= ? AND network = 'company' AND organization IS NOT NULL
GROUP BY organization ORDER BY visits DESC, organization`

const LANGUAGES = `
SELECT locale, count(*) AS visits FROM visits
WHERE started_at >= ?
GROUP BY locale ORDER BY visits DESC, locale IS NULL, locale`

/**
 * Views and presents per case, with the median stay: a page left open in a background tab for hours would drag a mean
 * far from how long people read. A case page's `view` and `leave` carry `case/<slug>`, its deck's `present` the bare
 * slug. The median is the middle stay, or the mean of the two middle ones when there are an even number
 */
const CASES = `
WITH scoped AS (
  SELECT e.type, e.ms, CASE WHEN e.type = 'present' THEN e.target ELSE substr(e.target, 6) END AS slug
  FROM events e JOIN visits v ON v.id = e.visit_id
  WHERE v.started_at >= ?
    AND (e.type IN ('view', 'leave') AND substr(e.target, 1, 5) = 'case/'
         OR e.type = 'present' AND e.target IS NOT NULL)
),
stays AS (
  SELECT slug, ms,
         row_number() OVER (PARTITION BY slug ORDER BY ms) AS rank,
         count(*) OVER (PARTITION BY slug) AS total
  FROM scoped WHERE type = 'leave' AND ms IS NOT NULL
),
medians AS (
  SELECT slug, round(avg(ms)) AS median_ms FROM stays
  WHERE rank IN ((total + 1) / 2, (total + 2) / 2)
  GROUP BY slug
),
counts AS (
  SELECT slug,
         count(CASE WHEN type = 'view' THEN 1 END) AS views,
         count(CASE WHEN type = 'present' THEN 1 END) AS presents
  FROM scoped GROUP BY slug
)
SELECT c.slug, c.views, m.median_ms, c.presents
FROM counts c LEFT JOIN medians m ON m.slug = c.slug
ORDER BY c.views DESC, c.presents DESC, c.slug`

const MESSAGE_COUNT =
  "SELECT count(*) AS messages FROM messages WHERE received_at >= ?"

/** The dashboard over the visits that started since `since`, and the messages received since then */
export async function dashboard(db: Database, since: Date): Promise<Dashboard> {
  const from = since.toISOString()
  const rows = async <T>(sql: string) =>
    (await db.prepare(sql).bind(from).all<T>()).results
  const [[totals], companies, languages, cases, [received]] = await Promise.all(
    [
      rows<Totals>(TOTALS),
      rows<Company>(COMPANIES),
      rows<Language>(LANGUAGES),
      rows<CaseFigures>(CASES),
      rows<{ messages: number }>(MESSAGE_COUNT),
    ]
  )
  return {
    visits: totals.visits,
    linked: totals.linked,
    downloads: totals.downloads,
    messages: received.messages,
    reach: { works: totals.works, cases: totals.cases, cv: totals.cv },
    networks: {
      company: totals.company,
      consumer: totals.consumer,
      unknown: totals.unknown,
    },
    companies,
    languages,
    cases,
  }
}

/** A draft as D1 keeps it (api/migrations/0005_drafts.sql) */
export interface DraftRow {
  readonly key: string
  readonly locale: string
  readonly text: string
  /** The first 8 hex digits of the SHA-256 of the published text when the draft began */
  readonly base: string
  readonly saved_at: string
}

/** Every draft, the latest saved first */
export async function draftRows(db: Database): Promise<DraftRow[]> {
  const { results } = await db
    .prepare(
      `SELECT key, locale, text, base, saved_at FROM drafts
       ORDER BY saved_at DESC, locale, key`
    )
    .all<DraftRow>()
  return results
}

/** A draft to write: its text, or null to drop it, and the base a new draft takes */
export interface DraftWrite {
  readonly key: string
  readonly locale: string
  readonly text: string | null
  readonly base: string
}

/**
 * Writes a draft, or drops it when its text is null, and records the save with the sign-in that holds `token`, in one
 * transaction. A new draft takes `base`; one already there keeps the base it began with, so a change published since
 * then still stops the publish
 */
export async function writeDraft(
  db: Database,
  { key, locale, text, base }: DraftWrite,
  token: string,
  at: Date
): Promise<void> {
  const when = at.toISOString()
  const save = db
    .prepare(
      `INSERT INTO draft_saves (key, locale, text, login, at) VALUES (?, ?, ?, ?, ?)`
    )
    .bind(key, locale, text, await sha256(token), when)
  const change =
    text === null
      ? db
          .prepare("DELETE FROM drafts WHERE key = ? AND locale = ?")
          .bind(key, locale)
      : db
          .prepare(
            `INSERT INTO drafts (key, locale, text, base, saved_at) VALUES (?, ?, ?, ?, ?)
             ON CONFLICT (key, locale) DO UPDATE SET text = excluded.text, saved_at = excluded.saved_at`
          )
          .bind(key, locale, text, base, when)
  await db.batch([save, change])
}

/** Every project Alan has placed */
export async function placementRows(
  db: Database
): Promise<{ readonly repo: string; readonly section: Section }[]> {
  const { results } = await db
    .prepare("SELECT repo, section FROM placements ORDER BY repo")
    .all<{ repo: string; section: Section }>()
  return results
}

/** Puts a project in a section, replacing the choice before */
export async function writePlacement(
  db: Database,
  repo: string,
  section: Section,
  at: Date
): Promise<void> {
  await db.batch([
    db
      .prepare(
        `INSERT INTO placements (repo, section, saved_at) VALUES (?, ?, ?)
         ON CONFLICT (repo) DO UPDATE SET section = excluded.section, saved_at = excluded.saved_at`
      )
      .bind(repo, section, at.toISOString()),
  ])
}
