/**
 * Which sites' pictures to take and which to drop: shared by scripts/shots.ts, which does it, and the admin mode,
 * which shows what is out of date
 */

/**
 * These draw wrong when rendered in software, which is all a GitHub runner has (looked over 2026-12-10): they are
 * pictured only on a machine with a GPU, and keep their picture elsewhere
 */
export const NEEDS_GPU: readonly string[] = [
  "demo-3js-Gallery0",
  "pokemon-gym-leaders",
]

/** A site that gets a picture */
export interface Pictured {
  repo: string
  /** When its repository was last pushed; this site's own is not tracked */
  pushedAt?: string
}

/** When each picture was taken, by repository (src/data/shots.json) */
export type Taken = Readonly<Record<string, string>>

/** Out of date: no picture yet, or the repository was pushed after the picture was taken */
export function isStale({ repo, pushedAt }: Pictured, taken: Taken): boolean {
  const at = taken[repo]
  if (at === undefined) return true
  return pushedAt !== undefined && Date.parse(pushedAt) > Date.parse(at)
}

/**
 * What `pnpm shots` pictures: the named sites, every one (`--all`), the out of date ones (`--stale`), or with no
 * argument those that have none yet. A name that matches no site is a mistake and throws
 */
export function targetsFor<Site extends Pictured>(
  sites: readonly Site[],
  taken: Taken,
  args: readonly string[]
): Site[] {
  const named = args.filter((arg) => !arg.startsWith("--"))
  if (named.length) {
    const unknown = named.filter((n) => !sites.some((s) => s.repo === n))
    if (unknown.length)
      throw new Error(`no live site called ${unknown.join(", ")}`)
    return sites.filter((s) => named.includes(s.repo))
  }
  if (args.includes("--all")) return [...sites]
  if (args.includes("--stale")) return sites.filter((s) => isStale(s, taken))
  return sites.filter((s) => taken[s.repo] === undefined)
}

/** Pictures of repositories the list no longer has (excluded, archived, gone): they come down with them */
export function orphaned(taken: Taken, listed: readonly string[]): string[] {
  return Object.keys(taken).filter((repo) => !listed.includes(repo))
}
