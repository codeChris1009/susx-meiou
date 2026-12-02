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
 * The headers file with the hashes added to the script-src of its policy: once each, sorted, so a build that changes
 * no script changes no byte. Throws when there is no policy or no script-src to extend, or when the line outgrows
 * Cloudflare's limit (then each page needs a rule of its own)
 */
export function withScriptHashes(
  headers: string,
  hashes: readonly string[]
): string {
  const sources = [...new Set(hashes)].sort()
  let policies = 0
  const lines = headers.split("\n").map((line) => {
    if (!/^\s*Content-Security-Policy:/i.test(line)) return line
    policies += 1
    if (!/script-src [^;]*/.test(line))
      throw new Error("the Content-Security-Policy has no script-src to extend")
    const extended = line.replace(/script-src ([^;]*)/, (_, allowed: string) =>
      ["script-src", allowed.trim(), ...sources].join(" ")
    )
    if (extended.length > LINE_LIMIT)
      throw new Error(
        `the Content-Security-Policy line is ${extended.length} characters, over Cloudflare's ${LINE_LIMIT}: give each page a rule of its own`
      )
    return extended
  })
  if (policies === 0) throw new Error("_headers has no Content-Security-Policy")
  return lines.join("\n")
}
