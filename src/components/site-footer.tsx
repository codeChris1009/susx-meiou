import { ArrowUp, ArrowUpRight } from "lucide-react"
import type { ReactNode } from "react"
import { Link } from "react-router"

import { Roll, actionVariants } from "@/components/action"
import { GithubMark } from "@/components/github-mark"
import { syncedOn, year } from "@/content"
import { casePath } from "@/features/cases/case"
import { SITE_CASE } from "@/features/cases/cases"
import { presentPath } from "@/features/present/path"
import {
  PrivacyPanel,
  PrivacySummary,
  usePrivacyNotice,
} from "@/features/privacy/privacy-notice"
import { notice } from "@/features/privacy/notice"
import { useReveal } from "@/hooks/use-reveal"
import { useI18n } from "@/i18n/i18n"
import { LIVE, SOURCE, type Locale } from "@/i18n/locales"
import { cn } from "@/lib/utils"
import { NAV, SECTION, useSectionHref } from "@/sections"
import { site } from "@/site"

function Column({ title, children }: { title: string; children: ReactNode }) {
  const { labels } = useI18n()
  return (
    <div>
      <p
        lang={labels}
        className="text-label tracking-26 text-muted-foreground uppercase"
      >
        {title}
      </p>
      <div className="mt-4 flex flex-col items-start gap-1">{children}</div>
    </div>
  )
}

const quiet = actionVariants({ tone: "quiet", className: "-mx-2.5 h-8" })

/**
 * Every published language, each named in itself. A machine-translated page says so here and points at the English it
 * came from (docs/cv-site-design.md §11)
 */
function LanguageList({ current }: { current: Locale }) {
  const { t, pathIn } = useI18n()
  const machine = LIVE.find((l) => l.tag === current)?.machine
  return (
    <>
      {LIVE.map((l) => (
        <a
          key={l.tag}
          href={pathIn(l.tag)}
          hrefLang={l.tag}
          lang={l.tag}
          aria-current={l.tag === current ? "page" : undefined}
          className={cn(quiet, "aria-[current=page]:text-foreground")}
        >
          <Roll>{l.name}</Roll>
        </a>
      ))}
      {machine && (
        <p className="mt-3 max-w-xs text-xs text-pretty text-muted-foreground">
          {t("footer.machine")}{" "}
          <a
            href={pathIn(SOURCE)}
            hrefLang={SOURCE}
            className="underline underline-offset-4 hover:text-foreground"
          >
            {t("footer.original")}
          </a>
        </p>
      )}
    </>
  )
}

/**
 * The colophon. Five short columns, the way a catalogue closes (where things are, where else to find them, in which
 * language, how it was made, what a visit records), then the page signs off as the loader opened it: the mark and the script wordmark, in metal.
 */
export function SiteFooter() {
  const reveal = useReveal<HTMLDivElement>()
  const privacy = usePrivacyNotice()
  const { t, labels, locale } = useI18n()
  const href = useSectionHref()
  return (
    <footer className="relative mt-12 overflow-hidden border-t">
      <div ref={reveal} className="reveal container-wide pt-20 pb-12">
        <div className="grid gap-12 sm:grid-cols-2 lg:grid-cols-5">
          <Column title={t("footer.index")}>
            {NAV.map((item) => (
              <a
                key={item.id}
                href={href(item.id)}
                lang={labels}
                className={quiet}
              >
                <Roll>{t(item.label)}</Roll>
              </a>
            ))}
            <Link to={presentPath(locale)} lang={labels} className={quiet}>
              <Roll>{t("footer.slides")}</Roll>
            </Link>
          </Column>
          <Column title={t("footer.elsewhere")}>
            <a
              href={site.github}
              target="_blank"
              rel="noopener"
              className={quiet}
            >
              <GithubMark aria-hidden className="size-3.5" />
              <Roll>GitHub</Roll>
              <ArrowUpRight
                aria-hidden
                className="size-3.5 transition-transform duration-500 ease-(--ease-settle) group-hover/action:translate-x-0.5 group-hover/action:-translate-y-0.5"
              />
            </a>
          </Column>
          <Column title={t("footer.language")}>
            <LanguageList current={locale} />
          </Column>
          <Column title={t("footer.colophon")}>
            <p className="prose-cjk max-w-xs text-sm text-pretty text-muted-foreground">
              {t("footer.colophonText")}
            </p>
            <Link
              to={casePath(locale, SITE_CASE)}
              className={cn(quiet, "mt-2")}
            >
              <Roll>{t("footer.howBuilt")}</Roll>
            </Link>
          </Column>
          <Column title={t(notice.title)}>
            <PrivacySummary shown={privacy.shown} onToggle={privacy.toggle} />
          </Column>
        </div>

        <PrivacyPanel shown={privacy.shown} onClose={privacy.close} />

        <div className="mt-20 flex items-center gap-5 sm:gap-7">
          <span
            aria-hidden
            className="brand-mark inline-block aspect-[1024/1292] h-14 shrink-0 sm:h-20 lg:h-28"
          />
          <p
            aria-hidden
            className="wordmark inline-block cursor-default px-[0.2em] text-6xl leading-[1.3] select-none sm:text-8xl lg:text-[10rem]"
          >
            {site.brand}
          </p>
        </div>
        <div className="hairline-metal mt-8" />
        <div
          lang={labels}
          className="mt-5 flex flex-col gap-3 text-label tracking-20 text-muted-foreground uppercase sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="tabular-nums">
            © {year} {site.name}
            <span aria-hidden className="mx-3 opacity-40">
              /
            </span>
            {t("footer.synced", { date: syncedOn })}
          </p>
          <a
            href={href(SECTION.hero)}
            className={cn(quiet, "self-start sm:self-auto")}
          >
            <Roll>{t("footer.top")}</Roll>
            <ArrowUp
              aria-hidden
              className="size-3.5 transition-transform duration-500 ease-(--ease-settle) group-hover/action:-translate-y-0.5"
            />
          </a>
        </div>
      </div>
    </footer>
  )
}
