import { type RouteConfig, route } from "@react-router/dev/routes"

/**
 * The home page, at `/` for the source language and `/<tag>/` for each other one (src/i18n/locales.ts), and each case
 * study under it at `work/<slug>/` (src/features/cases), the overview talk at `present/` (src/features/present), and the printable CV at `cv/`
 */
export default [
  route(":lang?/work/:slug", "routes/case.tsx"),
  route(":lang?/present", "routes/present.tsx"),
  route(":lang?/cv", "routes/cv.tsx"),
  route(":lang?", "routes/home.tsx"),
] satisfies RouteConfig
