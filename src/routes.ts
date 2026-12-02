import { type RouteConfig, route } from "@react-router/dev/routes"

/** One page, at `/` for the source language and `/<tag>` for each other one (src/i18n/locales.ts) */
export default [route(":lang?", "routes/home.tsx")] satisfies RouteConfig
