/**
 * The visit beacon (docs/cv-site-design.md §14): what the page tells meiou's API as a visitor moves through it.
 *
 * Nothing is stored on the device. A visit is a random id this page makes at load and holds in memory only; a tracking
 * link's code (`?r=k3f9x2`) is read once and taken off the address bar, so a link passed on to a colleague carries no
 * code. Do Not Track and Global Privacy Control silence the beacon entirely, and so does any address but the site's
 * own: a local preview or dev server runs the same build, and its visits are not visitors'. So does Alan's own tab in
 * the admin mode (features/admin/flag.ts), so his checking the site is not counted. Beacons go with
 * `navigator.sendBeacon` as text/plain, which needs no CORS preflight and survives the page closing.
 */
import { adminTab } from "@/features/admin/flag"
import { site } from "@/site"

export type BeaconType = "open" | "view" | "leave" | "download" | "present"

interface Beacon {
  visit: string
  type: BeaconType
  code?: string
  target?: string
  ms?: number
  locale?: string
}

/** The link code in a query string, if it is one; anything else is ignored */
export function linkCode(search: string): string | null {
  const code = new URLSearchParams(search).get("r")
  return code && /^[a-z0-9]{6,12}$/.test(code) ? code : null
}

/** The same address without the link code, for `history.replaceState` */
export function withoutCode(href: string): string {
  const url = new URL(href)
  url.searchParams.delete("r")
  return url.pathname + url.search + url.hash
}

/** Do Not Track, or Global Privacy Control (a newer signal not yet in TypeScript's DOM types) */
export function optedOut(
  nav: Navigator & { globalPrivacyControl?: boolean }
): boolean {
  return nav.doNotTrack === "1" || nav.globalPrivacyControl === true
}

/** Whether the page is the published site, by origin; localhost, a preview port or a copy elsewhere is not */
export function onSite(origin: string, siteUrl: string = site.url): boolean {
  return origin === new URL(siteUrl).origin
}

const visit = crypto.randomUUID()
// The prerender runs this module in Node, which has a navigator but no location
const quiet =
  typeof location === "undefined" ||
  typeof navigator === "undefined" ||
  !onSite(location.origin) ||
  optedOut(navigator) ||
  // Alan's own tab: the admin mode's pages count for nothing
  adminTab(location.search)

/** Send one beacon; a no-op when the visitor opted out or the browser cannot send one */
export function track(
  type: BeaconType,
  detail: Omit<Beacon, "visit" | "type"> = {}
): void {
  if (quiet || !("sendBeacon" in navigator)) return
  const body: Beacon = { visit, type, ...detail }
  navigator.sendBeacon(`${site.api}/api/beacon`, JSON.stringify(body))
}

/** At page load: start the visit, with the link code when the address had one, then drop the code from the address */
export function startVisit(): void {
  const code = linkCode(location.search)
  if (code) history.replaceState(history.state, "", withoutCode(location.href))
  track("open", {
    code: code ?? undefined,
    locale: navigator.language,
    target: location.pathname,
  })
}

/** Time a work being looked at: `view` now, `leave` with the duration when the returned function is called */
export function trackView(target: string): () => void {
  const start = performance.now()
  track("view", { target })
  return () =>
    track("leave", { target, ms: Math.round(performance.now() - start) })
}
