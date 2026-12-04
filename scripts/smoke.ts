/**
 * After a deploy: the live page answers, is this build (not a cached old one), every policy on it lets its inline
 * scripts run (else it never hydrates), and its assets load: the script and stylesheet it links, plus what the script
 * loads later (the lazy gallery chunks and the gallery frames), which a broken deploy would otherwise hide until
 * someone scrolls down. Every other prerendered page is fetched too: it must be this build, and every policy on it
 * must let its inline scripts run, since each page has its own rule.
 * Edge locations pick up a new version unevenly (seen: over 30 s for the page and its assets to agree), so it
 * retries for about two minutes before failing.
 * Every body it does not read is cancelled: Node's fetch keeps an unread body's connection open, and those kept the
 * process alive for 100 to 400 s after the check had passed.
 *
 *   pnpm smoke   # checks package.json "homepage" against the local build/client/
 */
import { readdir, readFile } from "node:fs/promises"

import { blockedScripts, pagePath } from "./csp-hashes.ts"

const { homepage } = JSON.parse(
  await readFile(new URL("../package.json", import.meta.url), "utf8")
) as { homepage: string }
const built = await readFile(
  new URL("../build/client/index.html", import.meta.url),
  "utf8"
)
// The hashed entry script names this exact build; React Router imports it from the page's inline bootstrap
const entry = /import\("(\/assets\/entry\.client-[^"]+\.js)"\)/.exec(built)?.[1]
if (!entry)
  throw new Error(
    "build/client/index.html has no entry script; run the build first"
  )

// Every prerendered page (each language's home, case studies and slides) carries its own CSP rule in _headers; a
// rule Cloudflare applies differently from wrangler dev (as `/` once did) shows only on the live page
const client = new URL("../build/client/", import.meta.url)
const pages = (await readdir(client, { recursive: true }))
  .map((file) => pagePath(file))
  .filter((path): path is string => path !== null && path !== "/")
  .sort()

const ATTEMPTS = 12
const WAIT_MS = 10_000

async function check(): Promise<string | null> {
  const page = await fetch(homepage, { cache: "no-store" })
  if (!page.ok) {
    await page.body?.cancel()
    return `GET ${homepage} → ${page.status}`
  }
  const html = await page.text()
  if (!html.includes(entry!)) return `live page does not reference ${entry} yet`
  // Every policy on the response must allow the page's inline scripts, or the page never hydrates
  const blocked = blockedScripts(
    html,
    page.headers.get("content-security-policy") ?? ""
  )
  if (blocked.length)
    return `the Content-Security-Policy blocks the page's inline scripts ${blocked.join(" ")}`
  for (const path of pages) {
    const res = await fetch(new URL(path, homepage), { cache: "no-store" })
    if (!res.ok) {
      await res.body?.cancel()
      return `GET ${path} → ${res.status}`
    }
    const page = await res.text()
    if (!page.includes(entry!)) return `${path} does not reference ${entry} yet`
    const stopped = blockedScripts(
      page,
      res.headers.get("content-security-policy") ?? ""
    )
    if (stopped.length)
      return `the Content-Security-Policy on ${path} blocks its inline scripts ${stopped.join(" ")}`
  }
  const linked = [
    ...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g),
  ].map((m) => m[1]!)
  // Follow scripts one level at a time: the entry imports the gallery chunk, which imports three.js
  const seen = new Set<string>()
  const queue = [...linked]
  while (queue.length) {
    const path = queue.shift()!
    if (seen.has(path)) continue
    seen.add(path)
    const res = await fetch(new URL(path, homepage))
    // Only scripts are read, for the chunks and frames they load; the status is all the rest has to show
    if (!res.ok || !path.endsWith(".js")) {
      await res.body?.cancel()
      if (!res.ok) return `GET ${path} → ${res.status}`
      continue
    }
    const code = await res.text()
    for (const ref of code.matchAll(/assets\/[\w.-]+\.(?:js|webp)/g)) {
      queue.push(`/${ref[0]}`)
    }
  }
  return null
}

for (let attempt = 1; ; attempt++) {
  const problem = await check()
  if (!problem) {
    console.log(
      `✓ ${homepage} serves ${entry} and every asset it loads, and ${pages.length} more pages whose policies let them hydrate`
    )
    break
  }
  if (attempt === ATTEMPTS) {
    console.error(`✘ ${problem}`)
    process.exit(1)
  }
  console.log(`… ${problem}, retrying`)
  await new Promise((r) => setTimeout(r, WAIT_MS))
}
