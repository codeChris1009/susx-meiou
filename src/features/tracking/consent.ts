/**
 * The visitor's answer to being recorded (docs/cv-site-design.md §14): the beacon sends nothing without a yes, and the
 * banner (consent-banner.tsx) asks until there is an answer. The answer is the one thing kept in a visitor's browser
 * for this, in localStorage, so it is asked once; the privacy notice says so and can change it
 */
import { useSyncExternalStore } from "react"

export type Consent = "yes" | "no"

const KEY = "consent"

const listeners = new Set<() => void>()

/** An answer the browser would not store; it holds until the page is left, over whatever is stored */
let unstored: Consent | null = null

/** The visitor's answer, or null before they give one */
export function consent(): Consent | null {
  if (unstored) return unstored
  try {
    const stored = localStorage.getItem(KEY)
    return stored === "yes" || stored === "no" ? stored : null
  } catch {
    // Storage is blocked: nothing was ever stored
    return null
  }
}

export function choose(answer: Consent): void {
  try {
    localStorage.setItem(KEY, answer)
    unstored = null
  } catch {
    unstored = answer
  }
  listeners.forEach((listener) => listener())
}

/** Hear of an answer, given on this page or in another tab; returns the way to stop */
export function onConsent(listener: () => void): () => void {
  const elsewhere = (event: StorageEvent) => {
    if (event.key === KEY) listener()
  }
  listeners.add(listener)
  addEventListener("storage", elsewhere)
  return () => {
    listeners.delete(listener)
    removeEventListener("storage", elsewhere)
  }
}

/** The answer as React reads it; undefined while a page is prerendered and hydrated, which knows of none */
export const useConsent = () =>
  useSyncExternalStore(onConsent, consent, () => undefined)
