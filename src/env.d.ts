/** Variables Vite reads from the environment at build time (vite.dev/guide/env-and-mode) */
interface ImportMetaEnv {
  /** Another meiou API for the contact form, e.g. a local Worker at http://localhost:8787; unset, the site's own */
  readonly VITE_API?: string
}
