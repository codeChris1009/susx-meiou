import { ArrowLeft, FileDown } from "lucide-react"
import type { ReactNode } from "react"
import { Link } from "react-router"

import { Roll, actionVariants } from "@/components/action"
import { casePath } from "@/features/cases/case"
import { CASES } from "@/features/cases/cases"
import { track } from "@/features/tracking/beacon"
import { type MessageKey, useI18n } from "@/i18n/i18n"
import { LIVE, pathOf } from "@/i18n/locales"
import { displayUrl } from "@/lib/format"
import { site } from "@/site"

import {
  type Entry,
  YEARS,
  beforeSoftware,
  education,
  experience,
  skills,
  yearsOf,
} from "./cv"
import { cvPdf } from "./path"

function Section({ title, children }: { title: string; children: ReactNode }) {
  const { labels } = useI18n()
  return (
    <section className="cv-doc-section">
      <h2 lang={labels}>{title}</h2>
      {children}
    </section>
  )
}

function Timeline({ entries }: { entries: readonly Entry[] }) {
  const { t } = useI18n()
  return (
    <ol className="cv-doc-timeline">
      {entries.map((e) => (
        <li key={e.text}>
          <span className="tabular-nums">{yearsOf(e.period, t("cv.now"))}</span>
          <span>{t(e.text)}</span>
        </li>
      ))}
    </ol>
  )
}

/**
 * The CV as one document (docs/cv-site-design.md §4): the hero's facts and cards, the case studies, set for an A4
 * page. scripts/cv-pdf.ts prints it at build into the PDF the hero's Download CV links to; on screen it carries a
 * way back and the same download. Public fields only (§5): no email, phone or employer names.
 */
export function CvPage() {
  const { t, labels, locale } = useI18n()
  const pdf = cvPdf(locale)
  return (
    <main className="cv-doc-page">
      <nav className="cv-doc-bar">
        <Link
          to={pathOf(locale)}
          className={actionVariants({ tone: "quiet", className: "-mx-2.5" })}
        >
          <ArrowLeft aria-hidden className="size-3.5" />
          <Roll>{site.brand}</Roll>
        </Link>
        <a
          href={pdf}
          download
          lang={labels}
          onClick={() => track("download", { target: locale })}
          className={actionVariants({ tone: "outline" })}
        >
          <FileDown aria-hidden className="size-3.5" />
          <Roll>{t("cv.download")}</Roll>
        </a>
      </nav>
      <article className="cv-doc">
        <header className="cv-doc-head">
          <h1>{site.name}</h1>
          <p className="cv-doc-role">{t("cv.positioning")}</p>
          <p className="cv-doc-facts">
            {[
              t("cv.years", { count: YEARS }),
              t("cv.place"),
              t("cv.remote"),
            ].join(" · ")}
          </p>
          <p className="cv-doc-facts">
            {[displayUrl(site.url), displayUrl(site.github)].join(" · ")}
          </p>
        </header>
        <Section title={t("cv.experience")}>
          <Timeline entries={experience} />
        </Section>
        <Section title={t("cv.skills")}>
          <dl className="cv-doc-skills">
            {skills.map((s) => (
              <div key={s.id}>
                <dt>{s.name}</dt>
                <dd>{t(s.where, { count: YEARS, languages: LIVE.length })}</dd>
              </div>
            ))}
          </dl>
        </Section>
        <Section title={t("cv.selected")}>
          <ul className="cv-doc-work">
            {CASES.map((study) => (
              <li key={study.slug}>
                <p>
                  <strong>{study.title}</strong>
                  <span>
                    {displayUrl(`${site.url}${casePath(locale, study.slug)}`)}
                  </span>
                </p>
                <p>{t(`case.${study.slug}.lede` as MessageKey)}</p>
              </li>
            ))}
          </ul>
        </Section>
        <Section title={t("cv.education")}>
          <Timeline entries={education} />
        </Section>
        <Section title={t("cv.before")}>
          <Timeline entries={[beforeSoftware]} />
        </Section>
        <Section title={t("cv.authorization")}>
          <p>{t("cv.authorization.text")}</p>
        </Section>
      </article>
    </main>
  )
}
