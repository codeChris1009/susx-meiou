/**
 * Which of the front page's two project lists each repository sits in. The site is built with the split in
 * curation.ts; Alan changes it in the admin mode, which writes to D1 (admin/src/placements.ts), and the page reads the
 * changes from meiou-api on every load. Free of React and Vite, since the admin Worker imports it too
 */

export type Section = "work" | "practice"

/** The choices made since the build, by repository */
export type Placements = Readonly<Record<string, Section>>

export const isSection = (value: unknown): value is Section =>
  value === "work" || value === "practice"

/** The choices in an answer from the API, `{"placements": {...}}`; null when it is not one */
export function placementsOf(body: unknown): Placements | null {
  const found: unknown =
    typeof body === "object" && body !== null && "placements" in body
      ? body.placements
      : null
  if (typeof found !== "object" || found === null) return null
  return Object.fromEntries(
    Object.entries(found).filter((entry): entry is [string, Section] =>
      isSection(entry[1])
    )
  )
}

/** The practice list the site was built with, with the later choices laid over it */
export function practiceWith(
  built: readonly string[],
  chosen: Placements
): string[] {
  const practice = new Set(built)
  for (const [repo, section] of Object.entries(chosen)) {
    if (section === "practice") practice.add(repo)
    else practice.delete(repo)
  }
  return [...practice]
}
