import type { Database } from "./store"
import type { Actions } from "./workflows"

/**
 * The admin Worker's settings: `SITE_ORIGIN` and `PUBLISH_REPOSITORY` sit in admin/wrangler.jsonc, the rest are
 * secrets, since the repository is public and `wrangler deploy` keeps secrets (admin/README.md). Until every one of
 * them is in place the Worker serves nothing, except the two for GitHub, which only the publish and picture buttons need
 */

/** The bindings Cloudflare hands the Worker; any of them is missing until the Worker is set up */
export interface Env {
  readonly SITE_ORIGIN?: string
  readonly TEAM_DOMAIN?: string
  readonly POLICY_AUD?: string
  readonly ADMIN_EMAIL?: string
  readonly DISCORD_WEBHOOK_URL?: string
  /** The GitHub repository whose workflows the buttons start, "owner/name" */
  readonly PUBLISH_REPOSITORY?: string
  /** A fine-grained token for that repository alone, with Actions: write */
  readonly PUBLISH_GITHUB_TOKEN?: string
  /** The D1 database `meiou`, bound in admin/wrangler.jsonc */
  readonly DB?: Database
}

export interface Config {
  /** The portfolio's origin, the one site allowed to call the API */
  readonly site: string
  /** The Access team domain, the tokens' issuer and the home of the keys they are signed with */
  readonly team: string
  /** The Access application's AUD tag */
  readonly audience: string
  /** The one email let in, lower-cased */
  readonly admin: string
  /** The Discord webhook login notices go to */
  readonly webhook: string
  /** Where sign-ins are recorded and the admin's data is read */
  readonly db: Database
  /** What the publish and picture buttons need; null until both settings are usable, and then only they are off */
  readonly actions: Actions | null
}

export type Settings =
  | { readonly kind: "ready"; readonly config: Config }
  | { readonly kind: "incomplete"; readonly names: readonly string[] }

/** A team domain is https://<team>.cloudflareaccess.com: its keys are fetched from there, so no other host is taken */
const TEAM_HOST = /^[a-z\d-]+\.cloudflareaccess\.com$/

/** The prefix every Discord webhook URL has */
export const WEBHOOKS = "https://discord.com/api/webhooks/"

const EMAIL = /^[^\s@]+@[^\s@]+$/

/** "owner/name", as it goes into GitHub's addresses */
const REPOSITORY = /^[A-Za-z\d-]+\/[\w.-]+$/

/** `env` checked: the settings when all are usable, else the names of those missing or malformed, never their values */
export function configure(env: Env): Settings {
  const site = origin(env.SITE_ORIGIN)
  const team = accessTeam(env.TEAM_DOMAIN)
  const audience = env.POLICY_AUD?.trim() || undefined
  const email = env.ADMIN_EMAIL?.trim().toLowerCase()
  const admin = email && EMAIL.test(email) ? email : undefined
  const webhook = env.DISCORD_WEBHOOK_URL?.startsWith(WEBHOOKS)
    ? env.DISCORD_WEBHOOK_URL
    : undefined
  const db = env.DB
  const repository = env.PUBLISH_REPOSITORY
  const token = env.PUBLISH_GITHUB_TOKEN?.trim()
  const actions =
    repository && REPOSITORY.test(repository) && token
      ? { repository, token }
      : null
  if (site && team && audience && admin && webhook && db) {
    return {
      kind: "ready",
      config: { site, team, audience, admin, webhook, db, actions },
    }
  }
  const checked = {
    SITE_ORIGIN: site,
    TEAM_DOMAIN: team,
    POLICY_AUD: audience,
    ADMIN_EMAIL: admin,
    DISCORD_WEBHOOK_URL: webhook,
    DB: db,
  }
  const names = Object.entries(checked)
    .filter(([, value]) => value === undefined)
    .map(([name]) => name)
  return { kind: "incomplete", names }
}

function origin(value: string | undefined): string | undefined {
  const url = value ? URL.parse(value) : null
  return url?.protocol === "https:" || url?.protocol === "http:"
    ? url.origin
    : undefined
}

function accessTeam(value: string | undefined): string | undefined {
  const url = value ? URL.parse(value) : null
  return url?.protocol === "https:" && TEAM_HOST.test(url.hostname)
    ? url.origin
    : undefined
}
