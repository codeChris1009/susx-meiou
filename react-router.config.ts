import type { Config } from "@react-router/dev/config"

import { LIVE, pathOf } from "./src/i18n/locales.ts"

/**
 * The site is static: no server renders at request time (docs/cv-site-design.md §6). Each listed path is rendered
 * once at build into build/client, so its HTML carries the page, then the bundle takes over in the browser. One page
 * per live language (src/i18n/locales.ts).
 */
export default {
  appDirectory: "src",
  ssr: false,
  prerender: LIVE.map((l) => pathOf(l.tag)),
} satisfies Config
