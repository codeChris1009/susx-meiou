import { type RouteConfig, route } from "@react-router/dev/routes"

/**
 * The home page, at `/` for the source language and `/<tag>/` for each other one (src/i18n/locales.ts), and each case
 * study under it at `work/<slug>/` (src/features/cases)
 */
export default [
  route(":lang?/work/:slug", "routes/case.tsx"),
  route(":lang?", "routes/home.tsx"),
] satisfies RouteConfig
