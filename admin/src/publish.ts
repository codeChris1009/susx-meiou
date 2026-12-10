/**
 * The publish button (docs/cv-site-design.md §7): GitHub is asked to run .github/workflows/publish.yml on main, which
 * does the publishing, and how its latest run stands. The token is good for the workflows of this one repository, and
 * is never logged
 */
import type { Post } from "./notify"

/** Whose workflow the button starts, and the token that may */
export interface Publishing {
  /** "owner/name" */
  readonly repository: string
  readonly token: string
}

/** A run of the workflow: the page to follow it on, and whether it is still going or how it ended */
export interface Run {
  readonly url: string
  readonly state: "running" | "succeeded" | "failed"
}

const WORKFLOW = "publish.yml"

/** The REST API version whose dispatch answers with the run it started */
const API_VERSION = "2026-03-10"

/** How long GitHub gets to answer, in milliseconds */
const PATIENCE = 10_000

/** One call to the workflow's part of GitHub's REST API; a body makes it a POST */
function ask(
  post: Post,
  { repository, token }: Publishing,
  path: string,
  body?: object
): Promise<Response> {
  return post(
    `https://api.github.com/repos/${repository}/actions/workflows/${WORKFLOW}/${path}`,
    {
      method: body ? "POST" : "GET",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${token}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
        // GitHub refuses a request without one
        "User-Agent": "meiou-admin",
        "X-GitHub-Api-Version": API_VERSION,
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(PATIENCE),
    }
  )
}

/** A property of a value from outside, whatever the value turns out to be */
const field = (value: unknown, name: string): unknown =>
  typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)[name]
    : undefined

/** The run's own page; the admin mode links to it, so anything outside the repository becomes the workflow's page */
function pageOf(run: unknown, { repository }: Publishing): string {
  const home = `https://github.com/${repository}/`
  const page = field(run, "html_url")
  return typeof page === "string" && page.startsWith(home)
    ? page
    : `${home}actions/workflows/${WORKFLOW}`
}

/** The error's name alone: its message may quote the request, token and all */
const nameOf = (error: unknown) =>
  error instanceof Error ? error.name : typeof error

/**
 * Starts the workflow on main; the page to follow it on, or null when GitHub did not take it. A call that got no
 * answer may have started a run all the same
 */
export async function startPublish(
  post: Post,
  publishing: Publishing
): Promise<string | null> {
  try {
    const response = await ask(post, publishing, "dispatches", { ref: "main" })
    if (!response.ok) {
      console.warn(
        `GitHub answered HTTP ${response.status}; no publish was started`
      )
      return null
    }
    return pageOf(await response.json().catch(() => null), publishing)
  } catch (error) {
    console.warn(
      `GitHub could not be reached (${nameOf(error)}); the publish may not have started`
    )
    return null
  }
}

/** The workflow's latest run on main, null before its first; the whole answer is null when GitHub would not say */
export async function latestPublish(
  post: Post,
  publishing: Publishing
): Promise<{ readonly run: Run | null } | null> {
  try {
    const response = await ask(post, publishing, "runs?branch=main&per_page=1")
    if (!response.ok) {
      console.warn(
        `GitHub answered HTTP ${response.status} for the latest publish`
      )
      return null
    }
    const runs = field(await response.json(), "workflow_runs")
    if (Array.isArray(runs) && runs.length === 0) return { run: null }
    const latest: unknown = Array.isArray(runs) ? runs[0] : undefined
    const status = field(latest, "status")
    if (typeof status !== "string") {
      console.warn("GitHub's list of publishes is not one this Worker knows")
      return null
    }
    const state =
      status !== "completed"
        ? "running"
        : field(latest, "conclusion") === "success"
          ? "succeeded"
          : "failed"
    return { run: { url: pageOf(latest, publishing), state } }
  } catch (error) {
    console.warn(`GitHub's latest publish could not be read (${nameOf(error)})`)
    return null
  }
}
