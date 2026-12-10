import { site } from "@/site"

/** The API to call: `VITE_API` for a local Worker (`VITE_API=http://localhost:8787 pnpm dev`), else the site's */
export const api = import.meta.env.VITE_API ?? site.api
