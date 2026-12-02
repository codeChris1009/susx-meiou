/** Who the site is about; the one place to change a name or profile link */
export const site = {
  /** The wordmark. meiou = Latin mei + Greek μου, both "of me" */
  brand: "susx.meiou",
  /** The person behind the work, as the hero introduces them */
  name: "Alan Su",
  role: "Fullstack Engineer",
  github: "https://github.com/codeChris1009",
  /** Where the site lives, as package.json "homepage" says; the address tracking links and link previews use */
  url: "https://susx-meiou.susx.workers.dev",
  /** The page title and the description search results and link previews show */
  title: "susx.meiou — 作品集",
  description:
    "susx 的線上作品：每一個都能直接打開來玩，部署在 Cloudflare Workers 與 GitHub Pages",
  /** meiou's API (api/), which receives the visit beacon; public/_headers allows it in connect-src */
  api: "https://meiou-api.susx.workers.dev",
} as const
