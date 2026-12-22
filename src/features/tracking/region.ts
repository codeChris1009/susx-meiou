/**
 * Whether a visit from where this page is open may be recorded (docs/cv-site-design.md §14): not in the European
 * Economic Area, nor where the country cannot be told. The API decides from the country Cloudflare sees, and drops
 * whatever arrives from there regardless. Until it has said yes, nobody is asked and nothing is sent
 */
import { useSyncExternalStore } from "react"

import { api } from "@/lib/api"

/** How long the API gets to answer, in milliseconds */
const PATIENCE = 10_000

let answer = false
let asked = false
const listeners = new Set<() => void>()

/** The API's answer; false until it has given one, and when it cannot be read */
export const recordable = () => answer

/** What a reply of GET /api/beacon/region says; anything but a clear yes is a no */
export const recordableOf = (body: unknown): boolean =>
  typeof body === "object" &&
  body !== null &&
  "recordable" in body &&
  body.recordable === true

async function ask() {
  try {
    const response = await fetch(`${api}/api/beacon/region`, {
      signal: AbortSignal.timeout(PATIENCE),
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    answer = recordableOf(await response.json())
  } catch (error) {
    console.warn("Nothing is recorded, the region could not be read:", error)
  }
  if (answer) for (const listener of listeners) listener()
}

/** Hear of a yes; the first to listen has the API asked. Returns the way to stop */
export function onRecordable(listener: () => void): () => void {
  listeners.add(listener)
  if (!asked) {
    asked = true
    void ask()
  }
  return () => {
    listeners.delete(listener)
  }
}

const unasked = () => () => undefined

/**
 * `recordable` as React reads it. `wanted` false never asks the API, for a browser that opts out and Alan's admin tab
 */
export const useRecordable = (wanted: boolean) =>
  useSyncExternalStore(wanted ? onRecordable : unasked, recordable, () => false)
