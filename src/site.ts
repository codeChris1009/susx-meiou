/** Who the site is about; the one place to change a name or profile link */
export const site = {
  /** The wordmark. meiou = Latin mei + Greek μου, both "of me" */
  brand: "susx.meiou",
  /** The person behind the work, as the hero introduces them */
  name: "Alan Su",
  role: "Fullstack Engineer",
  github: "https://github.com/codeChris1009",
  /** meiou's API (api/), which receives the visit beacon; public/_headers allows it in connect-src */
  api: "https://meiou-api.susx.workers.dev",
} as const
