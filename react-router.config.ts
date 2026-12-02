import type { Config } from "@react-router/dev/config"

/**
 * The site is static: no server renders at request time (docs/cv-site-design.md §6). Each listed path is rendered
 * once at build into build/client, so its HTML carries the page, then the bundle takes over in the browser.
 */
export default {
  appDirectory: "src",
  ssr: false,
  prerender: ["/"],
} satisfies Config
