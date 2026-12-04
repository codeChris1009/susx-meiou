/**
 * After `react-router build`: writes build/client/_headers from public/_headers, with a Content-Security-Policy rule
 * for each prerendered page that allows the hash of each of its inline scripts (scripts/csp-hashes.ts). Reading
 * public/, not the copy in build/, keeps a second run from adding the rules twice.
 *
 *   node scripts/csp.ts   # the last step of `pnpm build:site`
 */
import { readdir, readFile, writeFile } from "node:fs/promises"

import {
  type Page,
  inlineScripts,
  pagePath,
  scriptHash,
  withPageRules,
} from "./csp-hashes.ts"

const client = new URL("../build/client/", import.meta.url)
const files = (await readdir(client, { recursive: true })).filter((file) =>
  file.endsWith(".html")
)
const pages: Page[] = []
const shared: string[] = []
for (const file of files) {
  const html = await readFile(new URL(file, client), "utf8")
  const hashes = inlineScripts(html).map(scriptHash)
  const path = pagePath(file)
  if (path) pages.push({ path, hashes })
  else shared.push(...hashes)
}
const source = await readFile(
  new URL("../public/_headers", import.meta.url),
  "utf8"
)
await writeFile(
  new URL("_headers", client),
  withPageRules(source, shared, pages)
)
console.log(
  `csp: a rule for each of ${pages.length} pages, and ${new Set(shared).size} hashes for ${files.length - pages.length} pages served at any address`
)
