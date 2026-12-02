/**
 * After `react-router build`: writes build/client/_headers from public/_headers, with the hash of every inline script
 * in the prerendered pages added to the Content-Security-Policy (scripts/csp-hashes.ts). Reading public/, not the
 * copy in build/, keeps a second run from adding the hashes twice.
 *
 *   node scripts/csp.ts   # the last step of `pnpm build:site`
 */
import { readdir, readFile, writeFile } from "node:fs/promises"

import { inlineScripts, scriptHash, withScriptHashes } from "./csp-hashes.ts"

const client = new URL("../build/client/", import.meta.url)
const pages = (await readdir(client, { recursive: true })).filter((file) =>
  file.endsWith(".html")
)
const hashes: string[] = []
for (const page of pages) {
  const html = await readFile(new URL(page, client), "utf8")
  hashes.push(...inlineScripts(html).map(scriptHash))
}
const source = await readFile(
  new URL("../public/_headers", import.meta.url),
  "utf8"
)
await writeFile(new URL("_headers", client), withScriptHashes(source, hashes))
console.log(
  `csp: ${new Set(hashes).size} inline script hashes from ${pages.length} pages`
)
