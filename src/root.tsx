import { type ReactNode, useEffect } from "react"
import { Links, Meta, Outlet, Scripts } from "react-router"

import "./index.css"
import { ThemeProvider } from "@/components/theme-provider"
import { pageReady, startIntro } from "@/features/intro/intro"
import { startVisit } from "@/features/tracking/beacon"
import { resolve, semantic } from "@/theme/tokens"

/**
 * The document every page shares. No <ScrollRestoration />: it renders an inline script, which the
 * Content-Security-Policy would have to allow too, and this page restores nothing. The two inline scripts <Scripts />
 * renders are allowed by their hashes, which scripts/csp.ts writes into the policy after each build.
 */
export function Layout({ children }: { children: ReactNode }) {
  return (
    // zh-Hant-TW, not en: the browser picks glyphs for shared Han code points by `lang`, so this keeps them
    // Traditional. Hydration ignores the classes theme-init.js adds here before React runs
    <html lang="zh-Hant-TW" suppressHydrationWarning>
      <head>
        <meta charSet="UTF-8" />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="color-scheme" content="light dark" />
        <meta
          name="theme-color"
          content={resolve(semantic.light.background)}
          media="(prefers-color-scheme: light)"
        />
        <meta
          name="theme-color"
          content={resolve(semantic.dark.background)}
          media="(prefers-color-scheme: dark)"
        />
        <Meta />
        <Links />
        {/* Sets the theme class before first paint so a dark-mode visitor never sees a white flash. A blocking
            file, not an inline script, so the policy needs no hash for it */}
        <script src="/theme-init.js" />
      </head>
      <body>
        <Intro />
        <div id="root">{children}</div>
        <Scripts />
      </body>
    </html>
  )
}

/**
 * The entry loader: in the page's HTML, so it paints before the bundle runs, and driven by
 * src/features/intro/intro.ts once the page has hydrated. The mark fills, throwing sparks; it waits for the visitor
 * to press ENTER, then an aperture opens on the page
 */
function Intro() {
  return (
    <div id="intro" className="intro">
      <div className="intro-curtain" aria-hidden="true" />
      <canvas className="intro-sparks" aria-hidden="true" />
      <div className="intro-glow" aria-hidden="true" />
      <div className="intro-stage">
        <div className="intro-mark" aria-hidden="true">
          <span className="intro-mark-outline" />
          <span className="intro-mark-fill" />
          <span className="intro-mark-edge" />
        </div>
        <div className="intro-word" aria-hidden="true">
          <span className="intro-word-base">susx.meiou</span>
          <span className="intro-word-fill">susx.meiou</span>
        </div>
        <p className="intro-status sr-only" aria-live="polite" lang="en">
          Loading
        </p>
        <div className="intro-gate">
          <p className="intro-count" aria-hidden="true">
            Loading
            <span className="intro-count-rule" />
            <span className="intro-count-value">000</span>
          </p>
          <button className="intro-enter" type="button" lang="en">
            <span className="roll">
              <span className="roll-in">
                Enter
                <span className="roll-twin" aria-hidden="true">
                  Enter
                </span>
              </span>
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}

/** Whether the intro and the visit have started; StrictMode runs effects twice in development */
let started = false

export default function Root() {
  useEffect(() => {
    if (started) return
    started = true
    startIntro(pageReady())
    startVisit()
  }, [])

  return (
    // No transition-blocking <style> injection on theme change: the CSP (public/_headers) forbids inline styles
    <ThemeProvider disableTransitionOnChange={false}>
      <Outlet />
    </ThemeProvider>
  )
}

/** The prerender writes a fallback page for paths it did not render; Cloudflare serves 404.html for those instead */
export function HydrateFallback() {
  return null
}
