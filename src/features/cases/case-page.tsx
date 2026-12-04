import { ArrowLeft, ArrowUpRight } from "lucide-react"
import { useEffect } from "react"
import { Link } from "react-router"

import { Roll, actionVariants } from "@/components/action"
import { GithubMark } from "@/components/github-mark"
import { SiteFooter } from "@/components/site-footer"
import { SiteHeader } from "@/components/site-header"
import { trackView } from "@/features/tracking/beacon"
import { useScrollEffects } from "@/hooks/use-scroll-effects"
import { useScrollToAddress } from "@/hooks/use-scroll-to-address"
import { type MessageKey, useI18n } from "@/i18n/i18n"
import { pathOf } from "@/i18n/locales"
import { pad } from "@/lib/format"
import { PresentCase } from "@/features/present/case-deck"
import { SECTION } from "@/sections"

import { type CaseStudy, type Chapter, paragraphs } from "./case"
import { caseBySlug } from "./cases"

/** The page's top, which the header's scroll rule measures from */
const TOP = "case-top"

function Diagram({ study }: { study: CaseStudy }) {
  const { t } = useI18n()
  return (
    <figure className="case-diagram" aria-label={t("study.diagram")}>
      {study.architecture.map((lane) => (
        <div key={lane.id} className="case-lane">
          <p className="case-lane-label">
            {t(`case.${study.slug}.lane.${lane.id}` as MessageKey)}
          </p>
          <ol className="case-lane-nodes">
            {lane.nodes.map((node, i) => (
              <li key={`${node}-${i}`} className="case-node">
                {node}
              </li>
            ))}
          </ol>
        </div>
      ))}
    </figure>
  )
}

function Decisions({ study }: { study: CaseStudy }) {
  const { t, labels } = useI18n()
  const key = (n: number, part: string) =>
    `case.${study.slug}.decisions.${n}.${part}` as MessageKey
  return (
    <ol className="case-decisions">
      {Array.from({ length: study.decisions }, (_, i) => i + 1).map((n) => (
        <li key={n} className="case-decision">
          <span aria-hidden className="case-decision-no tabular-nums">
            {pad(n)}
          </span>
          <dl>
            <dt lang={labels}>{t("study.chose")}</dt>
            <dd className="font-medium text-foreground">
              {t(key(n, "chose"))}
            </dd>
            <dt lang={labels}>{t("study.gaveUp")}</dt>
            <dd>{t(key(n, "gaveUp"))}</dd>
            <dt lang={labels}>{t("study.why")}</dt>
            <dd>{t(key(n, "why"))}</dd>
          </dl>
        </li>
      ))}
    </ol>
  )
}

function ChapterSection({
  study,
  chapter,
  index,
}: {
  study: CaseStudy
  chapter: Chapter
  index: number
}) {
  const { t, labels } = useI18n()
  const body = t(`case.${study.slug}.${chapter}.body` as MessageKey)
  return (
    <section
      id={chapter}
      aria-labelledby={`${chapter}-title`}
      className="case-chapter"
    >
      <h2 id={`${chapter}-title`} className="case-chapter-title">
        <span
          aria-hidden
          className="case-chapter-no tabular-nums"
          lang={labels}
        >
          {pad(index + 1)}
        </span>
        {t(`study.chapter.${chapter}` as MessageKey)}
      </h2>
      <div className="case-prose prose-cjk">
        {paragraphs(body).map((text, i) => (
          <p key={i}>{text}</p>
        ))}
      </div>
      {chapter === "architecture" && <Diagram study={study} />}
      {chapter === "decisions" && <Decisions study={study} />}
    </section>
  )
}

/**
 * A case study (docs/cv-site-design.md §12): what it is and where it lives, then its chapters in their fixed order,
 * with the architecture drawn as lanes of the components a request passes through, and each decision as what was
 * chosen, what was given up and why. Present opens the same chapters as slides (src/features/present); the speaker
 * notes stay out of the page.
 */
export function CasePage({ slug }: { slug: string }) {
  const study = caseBySlug(slug)!
  const { t, labels, locale } = useI18n()
  useScrollEffects(TOP)
  useScrollToAddress(slug)
  useEffect(() => trackView(`case/${slug}`), [slug])

  return (
    <div className="flex min-h-svh flex-col">
      <SiteHeader />
      <main id={TOP} className="flex-1">
        <div className="container-wide pt-16 pb-28 lg:pt-24 lg:pb-36">
          <Link
            to={`${pathOf(locale)}#${SECTION.works}`}
            lang={labels}
            className={actionVariants({
              tone: "quiet",
              className: "-mx-2.5 h-8",
            })}
          >
            <ArrowLeft aria-hidden className="size-3.5" />
            <Roll>{t("study.back")}</Roll>
          </Link>

          <header className="case-head">
            <p
              lang={labels}
              className="text-eyebrow tracking-20 text-metal uppercase"
            >
              {t("study.label")}
            </p>
            <h1 className="display-cjk case-title">{study.title}</h1>
            <p className="prose-cjk case-lede text-pretty">
              {t(`case.${slug}.lede` as MessageKey)}
            </p>
            <div className="case-links">
              <a
                href={study.url}
                target="_blank"
                rel="noopener"
                lang={labels}
                className={actionVariants({ tone: "solid" })}
              >
                <Roll>{t("study.visit")}</Roll>
                <ArrowUpRight aria-hidden className="size-3.5" />
              </a>
              {study.sourceUrl && (
                <a
                  href={study.sourceUrl}
                  target="_blank"
                  rel="noopener"
                  lang={labels}
                  className={actionVariants({ tone: "outline" })}
                >
                  <GithubMark aria-hidden className="size-3.5" />
                  <Roll>{t("study.source")}</Roll>
                </a>
              )}
              <PresentCase study={study} />
            </div>
            <div className="case-stack">
              <p
                lang={labels}
                className="text-label tracking-26 text-muted-foreground uppercase"
              >
                {t("study.stack")}
              </p>
              <ul>
                {study.stack.map((tool) => (
                  <li key={tool}>{tool}</li>
                ))}
              </ul>
            </div>
          </header>

          <div className="case-body">
            <nav aria-label={t("study.contents")} className="case-toc">
              <ol>
                {study.chapters.map((chapter, i) => (
                  <li key={chapter}>
                    <a href={`#${chapter}`}>
                      <span aria-hidden className="tabular-nums">
                        {pad(i + 1)}
                      </span>
                      {t(`study.chapter.${chapter}` as MessageKey)}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
            <article>
              {study.chapters.map((chapter, i) => (
                <ChapterSection
                  key={chapter}
                  study={study}
                  chapter={chapter}
                  index={i}
                />
              ))}
            </article>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
