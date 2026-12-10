/** Who the site is about; the one place to change a name or profile link */
export const site = {
  /** The wordmark. meiou = Latin mei + Greek μου, both "of me" */
  brand: "susx.meiou",
  /** This repository's name, which its own picture goes by */
  repo: "susx-meiou",
  /** The person behind the work, as the hero introduces them */
  name: "Alan Su",
  github: "https://github.com/codeChris1009",
  /** Where the site lives, as package.json "homepage" says; the address tracking links and link previews use */
  url: "https://susx-meiou.susx.workers.dev",
  /** meiou's API (api/), which receives the visit beacon; public/_headers allows it in connect-src */
  api: "https://meiou-api.susx.workers.dev",
  /**
   * meiou-admin (admin/), the API behind Cloudflare Access that the admin mode calls; public/_headers allows it in
   * connect-src. Its /login sends Alan through Access's GitHub sign-in and back to the page he left
   */
  admin: "https://meiou-admin.susx.workers.dev",
  /**
   * The contact form's Cloudflare Turnstile site key: public, and valid only on site.url's hostname. Its secret key
   * is a Worker secret on the API (api/README.md)
   */
  turnstile: "0x4AAAAAAGdowDSLbRPd-1Gr",
} as const
