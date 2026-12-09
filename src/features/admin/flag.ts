/**
 * Whether this tab is in the admin mode (docs/cv-site-design.md §7, 後台): the address asks for it with `?admin`, or
 * Alan signed in earlier in this tab. The mark lives in sessionStorage and is set only after meiou-admin confirms his
 * session, so a visitor's browser never holds it, and closing the tab drops it. The privacy notice says so
 * (privacy.never.p3); notice.test.ts holds this to being the one module that touches sessionStorage.
 *
 * This module ships with every page (the root and the beacon read it); the admin mode itself is a chunk of its own.
 */

/** The query parameter that switches the admin mode on */
export const SWITCH = "admin"

/** The switch's value on the way back from signing in, so a check that still fails can say so */
export const RETURNING = "back"

const KEY = "meiou-admin"

/** This tab's sessionStorage; null without a window, or where the browser blocks it (reading it then throws) */
export function tabStorage(): Storage | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage
  } catch {
    return null
  }
}

/** Whether the page opens the admin mode: `search` has the switch, or this tab holds the mark */
export function adminTab(search: string, storage = tabStorage()): boolean {
  return new URLSearchParams(search).has(SWITCH) || signedIn(storage)
}

/** Whether this tab holds the mark */
export function signedIn(storage = tabStorage()): boolean {
  return storage?.getItem(KEY) === "1"
}

/** Mark this tab; called only once meiou-admin has confirmed Alan's session */
export function remember(storage = tabStorage()): void {
  try {
    storage?.setItem(KEY, "1")
  } catch {
    // A full or refused storage: the mode still holds on this page, and the next one needs `?admin` again
  }
}

/** Drop the mark, when Alan signs out */
export function forget(storage = tabStorage()): void {
  storage?.removeItem(KEY)
}

/** Whether `search` is the way back from signing in (`?admin=back`) */
export function returning(search: string): boolean {
  return new URLSearchParams(search).get(SWITCH) === RETURNING
}

/** `href` with the switch set to `value`, every other parameter and the fragment kept */
export function withSwitch(href: string, value = ""): string {
  const url = new URL(href)
  url.searchParams.set(SWITCH, value)
  return url.href
}

/** `href` without the switch, every other parameter and the fragment kept */
export function withoutSwitch(href: string): string {
  const url = new URL(href)
  url.searchParams.delete(SWITCH)
  return url.href
}
