/**
 * The front page's two project lists as they stand now: as built (curation.ts), then moved by what Alan has chosen
 * since, which the page asks meiou-api for once it is open (placement.ts). The prerendered page, and a visit where the
 * API cannot be read, show the lists as built
 */
import { useMemo, useSyncExternalStore } from "react"

import { showcaseWith } from "@/content"
import { api } from "@/lib/api"

import { type Placements, placementsOf } from "./placement"
import type { Showcase } from "./showcase"

/** How long the API gets to answer, in milliseconds */
const PATIENCE = 10_000

const BUILT: Placements = {}
let chosen = BUILT
let asked = false
/** Set by the admin mode, whose answer is newer than a read still on its way */
let settled = false
const listeners = new Set<() => void>()

function show(next: Placements) {
  chosen = next
  for (const listener of listeners) listener()
}

async function read() {
  try {
    const response = await fetch(`${api}/api/placements`, {
      signal: AbortSignal.timeout(PATIENCE),
    })
    const found = response.ok ? placementsOf(await response.json()) : null
    if (!found) throw new Error(`HTTP ${response.status}`)
    if (!settled) show(found)
  } catch (error) {
    console.warn("Showing the project lists as built:", error)
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (!asked) {
    asked = true
    void read()
  }
  return () => {
    listeners.delete(listener)
  }
}

/** Shows what the admin mode just read or saved, without a reload */
export function setPlacements(next: Placements) {
  settled = true
  show(next)
}

export function useShowcase(): Showcase {
  const placements = useSyncExternalStore(
    subscribe,
    () => chosen,
    () => BUILT
  )
  return useMemo(() => showcaseWith(placements), [placements])
}
