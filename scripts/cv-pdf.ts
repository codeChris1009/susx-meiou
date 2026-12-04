/**
 * Prints the CV page (src/features/cv/cv-page.tsx) of every live language into build/client as the PDF the hero's
 * Download CV links to (cvPdf in src/features/cv/path.ts). Runs after the build: it serves build/client from a local
 * port, so the page loads its fonts and styles exactly as the site does, and Chromium prints it to A4 in the light
 * theme, with real text.
 *
 *   pnpm cv:pdf                     # Playwright's own Chromium (CI installs it)
 *   pnpm cv:pdf --channel chrome    # the Chrome installed on this machine
 */
import { readFile, stat, writeFile } from "node:fs/promises"
import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { extname } from "node:path"
import { fileURLToPath } from "node:url"

import { chromium } from "playwright"

import { cvPath, cvPdf } from "../src/features/cv/path.ts"
import { LIVE } from "../src/i18n/locales.ts"

const client = fileURLToPath(new URL("../build/client/", import.meta.url))

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".png": "image/png",
}

/** A file under build/client for a request path: a directory's index.html, or nothing outside the folder */
async function fileFor(path: string): Promise<string | null> {
  const clean = decodeURIComponent(path.split("?")[0] ?? "/")
  if (clean.includes("..")) return null
  const file = `${client}${clean.slice(1)}${clean.endsWith("/") ? "index.html" : ""}`
  try {
    return (await stat(file)).isFile() ? file : null
  } catch {
    // No such file: the request is answered 404
    return null
  }
}

const server = createServer((req, res) => {
  void fileFor(req.url ?? "/").then(async (file) => {
    if (!file) {
      res.writeHead(404).end()
      return
    }
    res.writeHead(200, {
      "content-type": TYPES[extname(file)] ?? "application/octet-stream",
    })
    res.end(await readFile(file))
  })
})
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

const channelAt = process.argv.indexOf("--channel")
const channel = channelAt === -1 ? undefined : process.argv[channelAt + 1]
const browser = await chromium.launch({ channel })
try {
  const page = await browser.newPage({ colorScheme: "light" })
  for (const { tag } of LIVE) {
    await page.goto(`${origin}${cvPath(tag)}`, { waitUntil: "networkidle" })
    // A string, evaluated in the page: the scripts compile without the DOM types
    await page.evaluate("document.fonts.ready.then(() => true)")
    const pdf = await page.pdf({
      preferCSSPageSize: true,
      // White paper: the page's cream background stays on screen
      printBackground: false,
    })
    await writeFile(`${client}${cvPdf(tag).slice(1)}`, pdf)
    console.log(`cv: ${cvPdf(tag)} ${Math.round(pdf.length / 1024)} KB`)
  }
} finally {
  await browser.close()
  server.close()
}
