/**
 * The visit beacon (docs/cv-site-design.md §14): what the page tells meiou's API as a visitor moves through it.
 *
 * Nothing is sent until the visitor says yes (consent.ts), and what they did before saying so is never sent. From the
 * European Economic Area nothing is asked or sent at all (region.ts).
 *
 * A visit is a random id this page makes at load and holds in memory only; a tracking link's code (`?r=k3f9x2`) is read
 * once and taken off the address bar, so a link passed on to a colleague carries no code. Do Not Track and Global
 * Privacy Control silence the beacon entirely, and so does Alan's own tab in the admin mode (features/admin/flag.ts),
 * so his checking the site is not counted; neither is asked. Nor does any address but the site's own report: a local
 * preview or dev server runs the same build, and its visits are not visitors'.
 *
 * The API drops an event of a visit it has not seen open, so `open` goes first, with `fetch`, which tells the page when
 * it has arrived; the rest wait for that and go with `navigator.sendBeacon`. Both send text/plain, which needs no CORS
 * preflight and survives the page closing.
 */
import { adminTab } from "@/features/admin/flag"
import { site } from "@/site"

import { consent, onConsent } from "./consent"
import { onRecordable, recordable } from "./region"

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

/** Whether there is a visitor to ask: not a browser that already says no, nor Alan's tab in the admin mode */
export const askable =
  // The prerender runs this module in Node, which has a navigator but no location
  typeof location !== "undefined" &&
  typeof navigator !== "undefined" &&
  !optedOut(navigator) &&
  !adminTab(location.search)

/** Whether this page reports at all, once the visitor agrees */
const reports = askable && onSite(location.origin)

const allowed = () =>
  reports && consent() === "yes" && recordable() && "sendBeacon" in navigator

/** Hear of what may let this page send: the visitor's answer, or the API's about where they are */
function onAllowed(listener: () => void): () => void {
  const stops = [onConsent(listener), onRecordable(listener)]
  return () => stops.forEach((stop) => stop())
}

const endpoint = `${site.api}/api/beacon`

const bodyOf = (beacon: Omit<Beacon, "visit">) =>
  JSON.stringify({ visit, ...beacon })

/** Settles once the API has answered `open`; every other event waits on it */
let landed: () => void
const opened = new Promise<void>((resolve) => {
  landed = resolve
})

/** Send one beacon; a no-op unless the visitor agreed and this page reports */
export function track(
  type: BeaconType,
  detail: Omit<Beacon, "visit" | "type"> = {}
): void {
  if (!allowed()) return
  const body = bodyOf({ type, ...detail })
  // Asked again at the send: the answer may have turned to no while `open` was on its way
  void opened.then(() => {
    if (allowed()) navigator.sendBeacon(endpoint, body)
  })
}

/**
 * At page load: note how the visit arrived, with the link code when the address had one, and drop the code from the
 * address. The visit opens now if the visitor agreed before, otherwise when they do
 */
export function startVisit(): void {
  const code = linkCode(location.search)
  if (code) history.replaceState(history.state, "", withoutCode(location.href))
  if (!reports) return
  const body = bodyOf({
    type: "open",
    code: code ?? undefined,
    locale: navigator.language,
    target: location.pathname,
  })
  const open = () => {
    if (!allowed()) return
    stop()
    // Should `open` fail, the rest still go, and the API drops them
    void fetch(endpoint, {
      method: "POST",
      body,
      mode: "no-cors",
      keepalive: true,
    }).then(landed, landed)
  }
  const stop = onAllowed(open)
  open()
}

/** Time a work being looked at: `view` now, or once the visitor agrees, and `leave` with the time since then */
export function trackView(target: string): () => void {
  if (!reports) return () => undefined
  let since: number | null = null
  const look = () => {
    if (since !== null || !allowed()) return
    since = performance.now()
    track("view", { target })
  }
  const stop = onAllowed(look)
  look()
  return () => {
    stop()
    if (since === null) return
    track("leave", { target, ms: Math.round(performance.now() - since) })
  }
}
