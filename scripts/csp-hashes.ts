/**
 * Pure rules for letting a prerendered page's own inline scripts run under the Content-Security-Policy
 * (public/_headers). React Router starts each page with inline scripts, and a policy can allow a script by the
 * SHA-256 of its exact text: a hash-based strict CSP, the approach web.dev recommends for statically served pages
 * (https://web.dev/articles/strict-csp). Any other inline script, such as one injected into a page, still fails.
 * No I/O here, so every rule is unit-tested (csp-hashes.test.ts) and scripts/csp.ts only reads and writes the build.
 */
import { createHash } from "node:crypto"

/** Cloudflare's limit on one line of _headers, header name and value included */
export const LINE_LIMIT = 2000

/** Cloudflare's limit on the number of rules in _headers */
export const RULE_LIMIT = 100

const POLICY_LINE = /^\s*Content-Security-Policy:/i

const INLINE_SCRIPT = /<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi

/** The text of every <script> in the page that has no src, exactly as the browser hashes it */
export function inlineScripts(html: string): string[] {
  return [...html.matchAll(INLINE_SCRIPT)].map((match) => match[1]!)
}

/** A CSP source allowing exactly this script text */
export function scriptHash(text: string): string {
  return `'sha256-${createHash("sha256").update(text, "utf8").digest("base64")}'`
}

/**
 * The address a prerendered page answers at, from its file in the build: `zh-TW/work/fovea/index.html` is
 * `/zh-TW/work/fovea/`. Other HTML (the 404 page, the SPA fallback) is served at any address, so it has none
 */
export function pagePath(file: string): string | null {
  const parts = file.split(/[\\/]/).filter((part) => part && part !== ".")
  if (parts.at(-1) !== "index.html") return null
  return `/${parts
    .slice(0, -1)
    .map((part) => `${part}/`)
    .join("")}`
}

/** A policy line with the hashes added to its script-src: once each, sorted, so a build that changes no script changes no byte */
function extended(line: string, hashes: readonly string[]): string {
  if (!/script-src [^;]*/.test(line))
    throw new Error("the Content-Security-Policy has no script-src to extend")
  const sources = [...new Set(hashes)].sort()
  const result = line.replace(/script-src ([^;]*)/, (_, allowed: string) =>
    ["script-src", allowed.trim(), ...sources].join(" ")
  )
  if (result.length > LINE_LIMIT)
    throw new Error(
      `the Content-Security-Policy line is ${result.length} characters, over Cloudflare's ${LINE_LIMIT}`
    )
  return result
}

/**
 * The headers file with the hashes added to the script-src of its policy. Throws when there is no policy or no
 * script-src to extend, or when the line outgrows Cloudflare's limit
 */
export function withScriptHashes(
  headers: string,
  hashes: readonly string[]
): string {
  let policies = 0
  const lines = headers.split("\n").map((line) => {
    if (!POLICY_LINE.test(line)) return line
    policies += 1
    return extended(line, hashes)
  })
  if (policies === 0) throw new Error("_headers has no Content-Security-Policy")
  return lines.join("\n")
}

export interface Page {
  path: string
  hashes: readonly string[]
}

/**
 * The headers file with a rule of its own for each page, allowing only that page's inline scripts, so the policy of
 * one page does not grow with the number of pages. Each rule detaches the policy `/*` sets and sets its own: two
 * policies on one response would both apply, and Cloudflare joins a header two rules set. The policy `/*` keeps
 * allows the scripts of the HTML served at any address (`shared`), and the root page's too: on the root path Cloudflare
 * leaves the policy of `/*` in place beside the page's own (seen on the live site 2026-12-04, not in `wrangler dev`),
 * and the root page's scripts must pass both. Throws past Cloudflare's limit on rules
 */
export function withPageRules(
  headers: string,
  shared: readonly string[],
  pages: readonly Page[]
): string {
  const root = pages.find((page) => page.path === "/")?.hashes ?? []
  const base = withScriptHashes(headers, [...shared, ...root])
  const policy = headers.split("\n").find((line) => POLICY_LINE.test(line))!
  const indent = /^\s*/.exec(policy)![0]
  const rules = [...pages]
    .sort((a, b) => a.path.localeCompare(b.path))
    .map((page) =>
      [
        page.path,
        `${indent}! Content-Security-Policy`,
        extended(policy, page.hashes),
      ].join("\n")
    )
  const count =
    headers
      .split("\n")
      .filter((line) => /^\S/.test(line) && !line.startsWith("#")).length +
    rules.length
  if (count > RULE_LIMIT)
    throw new Error(
      `_headers would have ${count} rules, over Cloudflare's ${RULE_LIMIT}`
    )
  return [base.trimEnd(), ...rules].join("\n\n") + "\n"
}

/**
 * The inline scripts of a page that some policy on its response would block, as their hashes. A response may carry
 * several policies (fetch joins repeated headers with a comma); a script runs only if every one allows it
 */
export function blockedScripts(html: string, policies: string): string[] {
  const allowed = policies
    .split(",")
    .map((policy) => /script-src ([^;]*)/.exec(policy)?.[1] ?? "")
  return inlineScripts(html)
    .map(scriptHash)
    .filter((hash) => allowed.some((sources) => !sources.includes(hash)))
}
