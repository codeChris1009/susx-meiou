/**
 * Pictures each live site, and this one, into public/og/<repo>.jpg at the size link previews expect. A picture keeps
 * its address from one capture to the next, so a site can name it as its own og:image.
 *
 *   pnpm shots          # only the ones that have no picture yet (what CI runs after a sync)
 *   pnpm shots --all    # recapture everything, e.g. after a redesign
 *   pnpm shots fovea    # recapture the named repositories
 *
 * src/data/shots.json records when each was taken. WebGL / WebGPU scenes need a real GPU, and CI renders in software:
 * a capture that comes out blank is not kept.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises"

import { chromium } from "playwright"

import type { SyncFile } from "../src/features/projects/types.ts"
import { SHOT, shotPath } from "../src/lib/assets.ts"
import { site } from "../src/site.ts"
import { isBlank } from "./shot-check.ts"

const DATA = new URL("../src/data/projects.json", import.meta.url)
const TAKEN = new URL("../src/data/shots.json", import.meta.url)
const fileOf = (repo: string) =>
  new URL(`../public${shotPath(repo)}`, import.meta.url)
// Most of these open on an intro animation; give it time to reach the first real frame
const SETTLE_MS = Number(process.env.SHOT_SETTLE_MS ?? 6000)
/** The size a capture is scaled to before it is looked over */
const SAMPLE = { width: 120, height: 63 }

const args = process.argv.slice(2)
const all = args.includes("--all")
const named = new Set(args.filter((a) => !a.startsWith("--")))

const { projects } = JSON.parse(await readFile(DATA, "utf8")) as SyncFile
const taken = JSON.parse(
  await readFile(TAKEN, "utf8").catch(() => "{}")
) as Record<string, string>
const targets = [
  ...projects.filter((p) => p.online),
  { repo: site.repo, url: `${site.url}/` },
].filter((p) => (named.size ? named.has(p.repo) : all || !(p.repo in taken)))

if (!targets.length) {
  console.log("Every live site already has a picture")
  process.exit(0)
}

await mkdir(new URL(".", fileOf(site.repo)), { recursive: true })
// The installed Google Chrome, not a downloaded build: nothing to fetch, it is preinstalled on GitHub's Ubuntu
// runners, and it has the GPU paths (WebGPU) a headless shell lacks
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"],
})
let failed = 0
try {
  // A page of our own to look captures over: a site's policy may forbid it the picture
  const desk = await browser.newPage()
  const sample = async (jpeg: Buffer) =>
    (await desk.evaluate(`(async () => {
      const picture = new Image()
      picture.src = "data:image/jpeg;base64,${jpeg.toString("base64")}"
      await picture.decode()
      const paint = new OffscreenCanvas(${SAMPLE.width}, ${SAMPLE.height}).getContext("2d")
      paint.drawImage(picture, 0, 0, ${SAMPLE.width}, ${SAMPLE.height})
      return Array.from(paint.getImageData(0, 0, ${SAMPLE.width}, ${SAMPLE.height}).data)
    })()`)) as number[]

  for (const { repo, url } of targets) {
    const page = await browser.newPage({
      viewport: SHOT,
      colorScheme: "dark",
      // The same on this machine and in CI
      locale: "en-US",
      // This site's greeting changes language as it moves; held still, it reads in English
      reducedMotion: repo === site.repo ? "reduce" : "no-preference",
    })
    try {
      // This site asks before it records a visit; answered no, the question stays out of its own picture
      if (repo === site.repo)
        await page.addInitScript('localStorage.setItem("consent", "no")')
      await page.goto(url, { waitUntil: "load", timeout: 30_000 })
      await page.waitForTimeout(SETTLE_MS)
      // This site waits behind its ENTER gate; its picture is the page behind it
      if (repo === site.repo) {
        await page.keyboard.press("Enter")
        await page.waitForTimeout(SETTLE_MS)
      }
      const jpeg = await page.screenshot({ type: "jpeg", quality: 80 })
      if (isBlank(await sample(jpeg))) throw new Error("came out blank")
      await writeFile(fileOf(repo), jpeg)
      taken[repo] = new Date().toISOString()
      console.log(`✓ ${repo}`)
    } catch (error) {
      failed++
      console.error(`✘ ${repo}: ${(error as Error).message.split("\n")[0]}`)
    } finally {
      await page.close()
    }
  }
} finally {
  await browser.close()
}

const sorted = Object.entries(taken).sort(([a], [b]) => (a < b ? -1 : 1))
await writeFile(
  TAKEN,
  `${JSON.stringify(Object.fromEntries(sorted), null, 2)}\n`
)
// A missing picture is not fatal: the one taken before stays, and a card without any falls back to a typographic cover
if (failed) console.warn(`${failed} capture(s) failed`)
