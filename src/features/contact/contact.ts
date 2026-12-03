/**
 * Sending the contact form to meiou's API (POST /api/contact). The body is JSON sent as text/plain with no custom
 * header, a CORS simple request: no preflight, and the API's reply names the site so the page can read its status.
 */
import { site } from "@/site"

/** What the visitor typed; company may be empty */
export interface Draft {
  name: string
  email: string
  company: string
  message: string
}

/**
 * - `sent`: kept
 * - `refused`: Turnstile did not vouch for the token; a fresh one may pass
 * - `invalid`: the API refused a field the form should have caught
 * - `failed`: the network, or the API or Turnstile out of reach; trying again later may work
 */
export type Outcome = "sent" | "refused" | "invalid" | "failed"

/** The API to send to: `VITE_API` for a local Worker (`VITE_API=http://localhost:8787 pnpm dev`), else the site's */
export const api = import.meta.env.VITE_API ?? site.api

export function outcomeOf(status: number): Outcome {
  if (status >= 200 && status < 300) return "sent"
  if (status === 403) return "refused"
  if (status === 413 || status === 422) return "invalid"
  return "failed"
}

/** Send one message with its Turnstile token; never throws */
export async function send(
  draft: Draft,
  token: string,
  locale: string,
  post: typeof fetch = fetch
): Promise<Outcome> {
  try {
    const response = await post(`${api}/api/contact`, {
      method: "POST",
      body: JSON.stringify({ ...draft, locale, token }),
    })
    return outcomeOf(response.status)
  } catch {
    return "failed"
  }
}
