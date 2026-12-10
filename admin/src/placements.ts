/**
 * Where each project sits on the front page, Works or Practice. The admin mode saves it to D1 and the site reads it
 * from meiou-api on every load. Only the projects the site lists can be placed: the Worker bundles the list, and
 * CI/CD deploys it with every change to it
 */
import data from "../../src/data/projects.json"
import {
  isSection,
  type Placements,
  type Section,
} from "../../src/features/projects/placement"
import { placementRows, type Database } from "./store"

const LISTED: ReadonlySet<string> = new Set(
  data.projects.filter((p) => p.online).map((p) => p.repo)
)

export interface Placing {
  readonly repo: string
  readonly section: Section
}

/** `{"repo": "...", "section": "work" | "practice"}` for a project the site lists; null for anything else */
export function placingOf(body: unknown): Placing | null {
  if (
    typeof body !== "object" ||
    body === null ||
    !("repo" in body && "section" in body)
  ) {
    return null
  }
  const { repo, section } = body
  return typeof repo === "string" && LISTED.has(repo) && isSection(section)
    ? { repo, section }
    : null
}

/** Every choice made so far, as the API answers it */
export async function placements(
  db: Database
): Promise<{ readonly placements: Placements }> {
  const rows = await placementRows(db)
  return {
    placements: Object.fromEntries(rows.map((r) => [r.repo, r.section])),
  }
}
