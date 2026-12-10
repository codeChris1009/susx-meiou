/**
 * Pictures each live site, and this one, into public/og/<repo>.jpg at the size link previews expect. A picture keeps
 * its address from one capture to the next, so a site can name it as its own og:image.
 *
 *   pnpm shots          # only the ones that have no picture yet (what the weekly sync runs)
 *   pnpm shots --stale  # also those whose repository was pushed since their picture was taken
 *   pnpm shots --all    # recapture everything, e.g. after a redesign
 *   pnpm shots fovea    # recapture the named repositories
 *
 * A site whose first screen is a gate is walked to its view (scripts/shot-views.ts).
 * src/data/shots.json records when each was taken. CI renders in software: the sites that need a real GPU
 * (src/lib/pictures.ts) are left alone there, and a capture that comes out blank is not kept. A repository the list no
 * longer has loses its picture.
 *
 * A named site that could not be pictured fails the run; among many, the others still count.
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises"

import { chromium } from "playwright"

import type { SyncFile } from "../src/features/projects/types.ts"
import { SHOT, shotPath } from "../src/lib/assets.ts"
import { NEEDS_GPU, orphaned, targetsFor } from "../src/lib/pictures.ts"
import { site } from "../src/site.ts"
import { isBlank } from "./shot-check.ts"
import { VIEWS } from "./shot-views.ts"

const DATA = new URL("../src/data/projects.json", import.meta.url)
const TAKEN = new URL("../src/data/shots.json", import.meta.url)
const fileOf = (repo: string) =>
  new URL(`../public${shotPath(repo)}`, import.meta.url)
// Most of these open on an intro animation; give it time to reach the first real frame
const SETTLE_MS = Number(process.env.SHOT_SETTLE_MS ?? 6000)
/** The size a capture is scaled to before it is looked over */
const SAMPLE = { width: 120, height: 63 }

const args = process.argv.slice(2)

const { projects } = JSON.parse(await readFile(DATA, "utf8")) as SyncFile
const before = JSON.parse(
  await readFile(TAKEN, "utf8").catch(() => "{}")
) as Record<string, string>

const gone = orphaned(before, [...projects.map((p) => p.repo), site.repo])
for (const repo of gone) {
  await rm(fileOf(repo), { force: true })
  console.log(`- ${repo}`)
}
const taken = Object.fromEntries(
  Object.entries(before).filter(([repo]) => !gone.includes(repo))
)

async function record() {
  const sorted = Object.entries(taken).sort(([a], [b]) => (a < b ? -1 : 1))
  await writeFile(
    TAKEN,
    `${JSON.stringify(Object.fromEntries(sorted), null, 2)}\n`
  )
}

const targets = targetsFor(
  [
    ...projects.filter((p) => p.online),
    { repo: site.repo, url: `${site.url}/` },
  ],
  taken,
  args
)

if (!targets.length) {
  await record()
  console.log("Nothing to picture")
  process.exit(0)
}

await mkdir(new URL(".", fileOf(site.repo)), { recursive: true })
// The installed Google Chrome, not a downloaded build: nothing to fetch, it is preinstalled on GitHub's Ubuntu
// runners, and it has the GPU paths (WebGPU) a headless shell lacks
const browser = await chromium.launch({
  channel: "chrome",
  // The last one lets WebGL fall back to software where there is no GPU; only the owner's sites are loaded
  args: [
    "--enable-unsafe-webgpu",
    "--ignore-gpu-blocklist",
    "--enable-unsafe-swiftshader",
  ],
})
let failed = 0
try {
  // A page of our own to look captures over: a site's policy may forbid it the picture
  const desk = await browser.newPage()
  // What this machine can draw. Without fonts for them, Chinese characters come out as the same empty box
  const { cjk, renderer } = (await desk.evaluate(`(() => {
    const ink = (letter) => {
      const paint = new OffscreenCanvas(40, 40).getContext("2d")
      paint.font = "32px sans-serif"
      paint.fillText(letter, 2, 32)
      return paint.getImageData(0, 0, 40, 40).data.join()
    }
    const gl = new OffscreenCanvas(1, 1).getContext("webgl")
    const info = gl?.getExtension("WEBGL_debug_renderer_info")
    return {
      cjk: ink("漢") !== ink("字"),
      renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "none",
    }
  })()`)) as { cjk: boolean; renderer: string }
  if (!cjk) throw new Error("no Chinese font here (fonts-noto-cjk)")
  const gpu = !/swiftshader|llvmpipe|^none$/i.test(renderer)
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
    const view = VIEWS[repo] ?? {}
    const width = view.width ?? SHOT.width
    const page = await browser.newPage({
      viewport: {
        width,
        height: Math.round((width * SHOT.height) / SHOT.width),
      },
      deviceScaleFactor: SHOT.width / width,
      colorScheme: "dark",
      // The same on this machine and in CI
      locale: "en-US",
      reducedMotion: view.still ? "reduce" : "no-preference",
    })
    try {
      if (!gpu && NEEDS_GPU.includes(repo))
        throw new Error(
          "needs a GPU; run `pnpm shots` for it where there is one"
        )
      if (view.before) await page.addInitScript(view.before)
      await page.goto(`${url.replace(/\/?$/, "/")}${view.path ?? ""}`, {
        waitUntil: "load",
        timeout: 60_000,
      })
      await page.waitForTimeout(SETTLE_MS)
      await view.reach?.(page)
      const jpeg = await page.screenshot({ type: "jpeg", quality: 80 })
      if (isBlank(await sample(jpeg))) throw new Error("came out blank")
      await writeFile(fileOf(repo), jpeg)
      taken[repo] = new Date().toISOString()
      console.log(`✓ ${repo}`)
    } catch (error) {
      failed++
      const why = `${repo}: ${(error as Error).message.split("\n")[0]}`
      console.error(`✘ ${why}`)
      // On the run's own page, where the admin mode's link leads
      if (process.env.GITHUB_ACTIONS)
        console.log(`::warning title=Not pictured::${why}`)
    } finally {
      await page.close()
    }
  }
} finally {
  await browser.close()
}

await record()
// A missing picture is not fatal: the one taken before stays, and a card without any falls back to a typographic cover
if (failed) console.warn(`${failed} capture(s) failed`)
if (failed && args.some((arg) => !arg.startsWith("--"))) process.exitCode = 1
