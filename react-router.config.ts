import type { Config } from "@react-router/dev/config"

import { casePath } from "./src/features/cases/case.ts"
import { CASES } from "./src/features/cases/cases.ts"
import { LIVE, pathOf } from "./src/i18n/locales.ts"

/**
 * The site is static: no server renders at request time (docs/cv-site-design.md §6). Each listed path is rendered
 * once at build into build/client, so its HTML carries the page, then the bundle takes over in the browser. One home
 * page per live language (src/i18n/locales.ts), and one page per language for each case study (src/features/cases).
 */
export default {
  appDirectory: "src",
  ssr: false,
  prerender: LIVE.flatMap((l) => [
    pathOf(l.tag),
    ...CASES.map((study) => casePath(l.tag, study.slug)),
  ]),
} satisfies Config
