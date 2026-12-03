/** Who the site is about; the one place to change a name or profile link */
export const site = {
  /** The wordmark. meiou = Latin mei + Greek μου, both "of me" */
  brand: "susx.meiou",
  /** The person behind the work, as the hero introduces them */
  name: "Alan Su",
  github: "https://github.com/codeChris1009",
  /** Where the site lives, as package.json "homepage" says; the address tracking links and link previews use */
  url: "https://susx-meiou.susx.workers.dev",
  /** meiou's API (api/), which receives the visit beacon; public/_headers allows it in connect-src */
  api: "https://meiou-api.susx.workers.dev",
  /**
   * The contact form's Cloudflare Turnstile site key: public, and valid only on site.url's hostname. Its secret key
   * is a Worker secret on the API (api/README.md)
   */
  turnstile: "1x00000000000000000000AA",
} as const
