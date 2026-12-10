/**
 * The publish button (docs/cv-site-design.md §7): GitHub is asked to run .github/workflows/publish.yml on main, which
 * does the publishing. The token is good for starting workflows in this one repository, and is never logged
 */
import type { Post } from "./notify"

/** Whose workflow the button starts, and the token that may */
export interface Publishing {
  /** "owner/name" */
  readonly repository: string
  readonly token: string
}

const WORKFLOW = "publish.yml"

/** The REST API version whose dispatch answers with the run it started */
const API_VERSION = "2026-03-10"

/** How long GitHub gets to answer, in milliseconds */
const PATIENCE = 10_000

/**
 * Starts the workflow on main; the page to follow it on, or null when GitHub did not take it. A call that got no
 * answer may have started a run all the same
 */
export async function startPublish(
  post: Post,
  { repository, token }: Publishing
): Promise<string | null> {
  const home = `https://github.com/${repository}/`
  try {
    const response = await post(
      `https://api.github.com/repos/${repository}/actions/workflows/${WORKFLOW}/dispatches`,
      {
        method: "POST",
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          // GitHub refuses a request without one
          "User-Agent": "meiou-admin",
          "X-GitHub-Api-Version": API_VERSION,
        },
        body: JSON.stringify({ ref: "main" }),
        signal: AbortSignal.timeout(PATIENCE),
      }
    )
    if (!response.ok) {
      console.warn(
        `GitHub answered HTTP ${response.status}; no publish was started`
      )
      return null
    }
    const run: unknown = await response.json().catch(() => null)
    // The admin mode links to this, so only a page of the repository passes
    return typeof run === "object" &&
      run !== null &&
      "html_url" in run &&
      typeof run.html_url === "string" &&
      run.html_url.startsWith(home)
      ? run.html_url
      : `${home}actions/workflows/${WORKFLOW}`
  } catch (error) {
    const name = error instanceof Error ? error.name : typeof error
    console.warn(
      `GitHub could not be reached (${name}); the publish may not have started`
    )
    return null
  }
}
