import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import { reactRouter } from "@react-router/dev/vite"
import { defineConfig, type Plugin } from "vite"

/**
 * The 404 page is static, outside the bundle, so it cannot import the self-hosted Geist the way the app does. This
 * emits the Latin slice at a fixed path for public/404.css to load: same file, same origin, so font-src stays self.
 */
function notFoundFont(): Plugin {
  const file = resolve(
    import.meta.dirname,
    "node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2"
  )
  return {
    name: "not-found-font",
    apply: "build",
    // The prerender builds a server bundle too; the font belongs with the files Cloudflare serves
    applyToEnvironment: (environment) => environment.name === "client",
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "fonts/geist-latin.woff2",
        source: readFileSync(file),
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  // React Router (react-router.config.ts) brings React's transform and refresh. Vitest runs plain modules and needs
  // neither its routes nor its prerender
  plugins: [
    !process.env.VITEST && reactRouter(),
    tailwindcss(),
    notFoundFont(),
  ],
  build: {
    // Fonts always ship as files: Vite inlines small assets as data: URIs, which the CSP (public/_headers) rightly
    // blocks under font-src 'self'. Other small assets keep the default inlining.
    assetsInlineLimit: (file) =>
      /\.(woff2?|ttf|otf)$/.test(file) ? false : undefined,
    rolldownOptions: {
      output: {
        // three.js in a chunk of its own: it changes only on upgrade, so a change to the gallery scene re-downloads a
        // few kB of scene code, not the whole engine. Both load only when the gallery nears the viewport.
        codeSplitting: {
          groups: [{ name: "three", test: /node_modules[\\/]three[\\/]/ }],
        },
      },
    },
    // The three chunk is ~550 kB minified (~140 kB gzip) by itself and lazy; the entry bundle stays well under this
    chunkSizeWarningLimit: 600,
  },
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
})
