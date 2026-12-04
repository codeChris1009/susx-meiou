/**
 * Cloudflare Turnstile for the contact form: the script loads the first time the form opens, never with the page, so
 * a visitor who does not write loads nothing from a third party. The widget is rendered explicitly into the form and
 * hands its token to a callback; the API redeems the token with the secret key (api/src/meiou/features/contact).
 *
 * The site's own key works only on the site's hostname. Anywhere else (the dev server, a local preview) the page uses
 * Turnstile's published test key, which always passes and which only a test secret key accepts, so a copy of the page
 * elsewhere can never get a message into production.
 */
import { onSite } from "@/features/tracking/beacon"
import { site } from "@/site"

/** Turnstile's test site key: always passes, visibly (developers.cloudflare.com/turnstile/troubleshooting/testing/) */
export const TEST_SITE_KEY = "1x00000000000000000000AA"

/** The action the API requires a token to name (ACTION in api/src/meiou/features/contact/turnstile.py) */
export const ACTION = "contact"

const SCRIPT =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"

/** The site key for a page at `origin` */
export function siteKey(origin: string): string {
  return onSite(origin) ? site.turnstile : TEST_SITE_KEY
}

/** What the page asks of the widget; the rest of Turnstile's options keep their defaults */
export interface WidgetOptions {
  sitekey: string
  action: string
  theme: "light" | "dark"
  size: "flexible"
  callback: (token: string) => void
  "expired-callback": () => void
}

/** The part of `window.turnstile` the page uses */
export interface Turnstile {
  render: (container: HTMLElement, options: WidgetOptions) => string
  reset: (widget: string) => void
  remove: (widget: string) => void
}

let loading: Promise<Turnstile> | undefined

/** Load Turnstile's script once; a failed load may be tried again */
export function loadTurnstile(): Promise<Turnstile> {
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement("script")
    script.src = SCRIPT
    script.async = true
    script.addEventListener("load", () => {
      const turnstile = (window as { turnstile?: Turnstile }).turnstile
      if (turnstile) resolve(turnstile)
      else reject(new Error("Turnstile loaded without window.turnstile"))
    })
    script.addEventListener("error", () => {
      loading = undefined
      script.remove()
      reject(new Error("Turnstile did not load"))
    })
    document.head.append(script)
  })
  return loading
}
