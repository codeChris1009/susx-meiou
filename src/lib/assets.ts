/**
 * `import.meta.glob(..., { query: "?url", import: "default", eager: true })` keys its result by source path; the page
 * wants it keyed by file name. `/src/assets/gallery/fovea.webp` → `fovea`. Only the last extension goes, so repository
 * names with dots (`name-0.0.0.jpg`) survive.
 */
export function byFileStem(
  modules: Readonly<Record<string, string>>
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(modules).map(([path, url]) => [
      path.slice(path.lastIndexOf("/") + 1).replace(/\.[^.]+$/, ""),
      url,
    ])
  )
}

/** The size link previews expect (Open Graph): every site is captured at it, and the cards keep its shape */
export const SHOT = { width: 1200, height: 630 } as const

/** Where a site's picture is served: an address that stays, so the site can name it as its own og:image */
export const shotPath = (repo: string) => `/og/${repo}.jpg`
