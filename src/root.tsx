import { lazy, type ReactNode, Suspense, useEffect, useMemo } from "react"
import {
  Links,
  Meta,
  Outlet,
  Scripts,
  useLocation,
  useRouteLoaderData,
} from "react-router"

import "./index.css"
import { ThemeProvider } from "@/components/theme-provider"
import { adminTab } from "@/features/admin/flag"
import { pageReady, startIntro } from "@/features/intro/intro"
import { startVisit } from "@/features/tracking/beacon"
import { ConsentBanner } from "@/features/tracking/consent-banner"
import { casePath } from "@/features/cases/case"
import { cvPath } from "@/features/cv/path"
import { presentPath } from "@/features/present/path"
import { useHydrated } from "@/hooks/use-hydrated"
import { I18nProvider, useI18n } from "@/i18n/i18n"
import { SOURCE, htmlLang, pathOf, type Locale } from "@/i18n/locales"
import source from "@/i18n/messages/en-US.json"
import { SECTION, href } from "@/sections"
import { resolve, semantic } from "@/theme/tokens"

import type { loader as caseLoader } from "./routes/case"
import type { loader as cvLoader } from "./routes/cv"
import type { loader as homeLoader } from "./routes/home"
import type { loader as presentLoader } from "./routes/present"

/**
 * The document every page shares. No <ScrollRestoration />: it renders an inline script, which the
 * Content-Security-Policy would have to allow too, and this page restores nothing. The two inline scripts <Scripts />
 * renders are allowed by their hashes, which scripts/csp.ts writes into the policy after each build.
 */
export function Layout({ children }: { children: ReactNode }) {
  // The page's language comes from its route; a page that failed to load falls back to the source language
  const study = useRouteLoaderData<typeof caseLoader>("routes/case")
  const home = useRouteLoaderData<typeof homeLoader>("routes/home")
  const talk = useRouteLoaderData<typeof presentLoader>("routes/present")
  const cv = useRouteLoaderData<typeof cvLoader>("routes/cv")
  const page = study ?? talk ?? cv ?? home
  const locale = page?.locale ?? SOURCE
  const slug = study?.slug
  const presenting = talk !== undefined
  const reading = cv !== undefined
  const pathIn = useMemo(
    () =>
      slug
        ? (tag: Locale) => casePath(tag, slug)
        : presenting
          ? presentPath
          : reading
            ? cvPath
            : pathOf,
    [slug, presenting, reading]
  )
  return (
    // Hydration ignores the classes theme-init.js adds here before React runs
    <html lang={htmlLang(locale)} suppressHydrationWarning>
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
        <I18nProvider
          locale={locale}
          messages={page?.messages ?? source}
          pathIn={pathIn}
          home={!study && !presenting && !reading}
        >
          <Intro />
          <div id="root">{children}</div>
        </I18nProvider>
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
  const { t, labels } = useI18n()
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
        <p
          className="intro-status sr-only"
          aria-live="polite"
          lang={labels}
          data-ready={t("intro.ready")}
        >
          {t("intro.loading")}
        </p>
        <div className="intro-gate">
          <p className="intro-count" aria-hidden="true" lang={labels}>
            {t("intro.loading")}
            <span className="intro-count-rule" />
            <span className="intro-count-value">000</span>
          </p>
          <button className="intro-enter" type="button" lang={labels}>
            <span className="roll">
              <span className="roll-in">
                {t("intro.enter")}
                <span className="roll-twin" aria-hidden="true">
                  {t("intro.enter")}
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
      <ConsentPrompt />
      <AdminSwitch />
    </ThemeProvider>
  )
}

/** The consent banner, pointed at the privacy notice: in this page's footer, or the home page's where it has none */
function ConsentPrompt() {
  const { locale } = useI18n()
  const cv = useRouteLoaderData<typeof cvLoader>("routes/cv")
  const talk = useRouteLoaderData<typeof presentLoader>("routes/present")
  const privacy = href(SECTION.privacy)
  return (
    <ConsentBanner
      details={cv || talk ? `${pathOf(locale)}${privacy}` : privacy}
    />
  )
}

/** The admin mode (features/admin), a chunk of its own that only a tab with `?admin` or Alan's mark downloads */
const AdminMode = lazy(() => import("@/features/admin/admin-mode"))

/** Opens the admin mode after hydration, when the address or the tab asks for it; the prerendered HTML never has it */
function AdminSwitch() {
  const hydrated = useHydrated()
  const { search } = useLocation()
  if (!hydrated || !adminTab(search)) return null
  return (
    <Suspense fallback={null}>
      <AdminMode />
    </Suspense>
  )
}

/** The prerender writes a fallback page for paths it did not render; Cloudflare serves 404.html for those instead */
export function HydrateFallback() {
  return null
}
