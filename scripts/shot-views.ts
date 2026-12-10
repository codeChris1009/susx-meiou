/**
 * The view a site is pictured at, where its first screen is a gate rather than the work (the owner chooses them). The
 * steps are part of the picture: without them a recapture would go back to the gate.
 */
import type { Page } from "playwright"

import { site } from "../src/site.ts"

export interface View {
  /** Under the site's address */
  path?: string
  /** The width of the window, where the layout wants a wide one; the picture is scaled to size either way */
  width?: number
  /** Ask the site to hold still (prefers-reduced-motion) */
  still?: boolean
  /** Script that runs before the site's own */
  before?: string
  /** From the loaded page to the view */
  reach?: (page: Page) => Promise<void>
}

/**
 * Past the gate, the room turns by a click on an arrow drawn into the 3D scene, and the caption says which painting is
 * in front. The points are those of a window 1920 wide
 */
async function toTheSeascape(page: Page) {
  await page.mouse.click(960, 504)
  await page.waitForTimeout(10_000)
  for (let turn = 0; turn < 8; turn++) {
    await page.mouse.click(1453, 650)
    await page.waitForTimeout(3500)
    if ((await page.innerText("body")).includes("Seascape Zeeland")) {
      // The ring that follows the pointer, out of the picture's way
      await page.mouse.move(1500, 120)
      await page.waitForTimeout(2000)
      return
    }
  }
  throw new Error("the seascape never came round")
}

export const VIEWS: Readonly<Record<string, View>> = {
  // This site asks before it records a visit, so it is answered no; its greeting changes language as it moves, so it
  // is held still; and it waits behind its ENTER gate
  [site.repo]: {
    still: true,
    before: 'localStorage.setItem("consent", "no")',
    reach: async (page) => {
      await page.keyboard.press("Enter")
      await page.waitForTimeout(6000)
    },
  },
  "demo-3js-Gallery0": { width: 1920, reach: toTheSeascape },
  "pokemon-rivals": {
    width: 1920,
    // Past "press any button", then the line-up takes its places
    reach: async (page) => {
      await page.keyboard.press("Enter")
      await page.waitForTimeout(9000)
    },
  },
  "yi-64": { path: "trigrams", width: 1920 },
}
