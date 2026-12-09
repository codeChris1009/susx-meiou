/**
 * The Discord notice `/login` sends, so a login Alan did not make shows at once (docs/cv-site-design.md §7). Only that
 * way in sends it: a token first used on another path sends none, which is safe while the API holds no data, and §7
 * says what changes before it does. The same rules as the API's notices (api/src/meiou/kernel/notify.py): a short
 * summary, sent once after the response with no retry, values as plain text, no pings, no link previews, and the
 * webhook URL never logged
 */

/** Where Cloudflare's edge places a request: the network's organization and the country */
export interface Edge {
  readonly asOrganization?: string
  readonly country?: string
}

/** How the Worker reaches Discord: `fetch`, or a stand-in in tests */
export type Post = (url: string, init: RequestInit) => Promise<Response>

/** Discord's message flag that turns off link previews */
const SUPPRESS_EMBEDS = 1 << 2

/** The longest a value runs in a notice, in characters, before it is cut */
const LONGEST = 100

/** Characters Discord reads as markdown, mentions or links; a value never starts a line, so `#` and `-` stay */
const MARKDOWN = /[\\*_~`|<>()[\]:@]/g

const COUNTRY = /^[A-Z][A-Z\d]$/

/** `value` as literal text in a notice: one line, at most `LONGEST` characters, its markdown escaped */
export function plain(value: string): string {
  const characters = Array.from(value.split(/\s+/).filter(Boolean).join(" "))
  const line =
    characters.length > LONGEST
      ? `${characters.slice(0, LONGEST - 1).join("")}…`
      : characters.join("")
  return line.replace(MARKDOWN, "\\$&")
}

/** What a login notice says: that Alan signed in, and the network and country the request came from */
export function loginNotice(edge: Edge): string {
  const network = edge.asOrganization ? plain(edge.asOrganization) : "未知網路"
  const country =
    edge.country && COUNTRY.test(edge.country) ? edge.country : undefined
  return ["後台登入", network, country].filter(Boolean).join(" · ")
}

/** Sends `notice` once; a failure is logged and the notice dropped, since the login it reports has already happened */
export async function announce(
  post: Post,
  webhook: string,
  notice: string
): Promise<void> {
  const body = {
    content: notice,
    allowed_mentions: { parse: [] },
    flags: SUPPRESS_EMBEDS,
  }
  try {
    const response = await post(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    if (!response.ok) {
      console.warn(
        `Discord answered HTTP ${response.status}; the notice is dropped`
      )
    }
  } catch (error) {
    const name = error instanceof Error ? error.name : typeof error
    console.warn(
      `Discord could not be reached (${name}); the notice is dropped`
    )
  }
}
