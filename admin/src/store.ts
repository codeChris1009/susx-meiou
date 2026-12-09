/**
 * What the admin API reads and writes in D1, the database meiou-api also uses (schema in api/migrations). Every value
 * is a bound parameter, and the API reaches no table or statement beyond the ones below: it cannot run other SQL or
 * delete anything (docs/cv-site-design.md §7)
 */
import type { Edge } from "./notify"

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

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text)
  )
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("")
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

/** Lowercase letters and digits without the ones read alike (i, l, o, 0, 1), as api/tools/links.py uses */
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
