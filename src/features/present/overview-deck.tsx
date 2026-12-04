import { useCallback, useMemo } from "react"
import { Link, useNavigate } from "react-router"

import { casePath } from "@/features/cases/case"
import { CASES } from "@/features/cases/cases"
import {
  type Entry,
  YEARS,
  beforeSoftware,
  education,
  experience,
  skills,
  yearsOf,
} from "@/features/cv/cv"
import { type MessageKey, useI18n } from "@/i18n/i18n"
import { LIVE, pathOf } from "@/i18n/locales"
import { pad } from "@/lib/format"
import { site } from "@/site"

import { Deck, type DeckSlide } from "./deck"

/** The overview's numbered sections, in order; each heads its slides */
const SECTIONS = {
  experience: "cv.experience",
  skills: "present.skills",
  cases: "present.cases",
} as const satisfies Record<string, MessageKey>

type Section = keyof typeof SECTIONS

function Head({ section, title }: { section: Section; title?: string }) {
  const { t, labels } = useI18n()
  const no = Object.keys(SECTIONS).indexOf(section) + 1
  return (
    <header className="slide-head">
      <p lang={labels} className="slide-eyebrow">
        <span className="tabular-nums">{pad(no)}</span>
        {t(SECTIONS[section])}
      </p>
      <p className="slide-context">{title ?? site.name}</p>
    </header>
  )
}

function Timeline({ entries }: { entries: readonly Entry[] }) {
  const { t } = useI18n()
  return (
    <ol className="slide-timeline">
      {entries.map((e) => (
        <li key={e.text}>
          <span className="tabular-nums">{yearsOf(e.period, t("cv.now"))}</span>
          <span className="prose-cjk">{t(e.text)}</span>
        </li>
      ))}
    </ol>
  )
}

/**
 * The talk that opens an interview (docs/cv-site-design.md §3): who Alan is, the work so far, the skills and where each
 * was used, then the case studies, each a link into its own slides. Every word is one the home page already carries,
 * and it has no speaker notes: nothing in the source says what to say over it.
 */
export function OverviewDeck() {
  const { t, labels, locale } = useI18n()
  const navigate = useNavigate()
  const slides = useMemo<DeckSlide[]>(
    () => [
      {
        id: "cover",
        section: null,
        notes: null,
        content: (
          <div className="slide-cover">
            <h1 className="slide-title display-cjk">{site.name}</h1>
            <p className="slide-lede prose-cjk">{t("cv.positioning")}</p>
            <p className="slide-facts">
              {[
                t("cv.years", { count: YEARS }),
                t("cv.place"),
                t("cv.remote"),
              ].join(" · ")}
            </p>
          </div>
        ),
      },
      {
        id: "experience",
        section: "experience",
        notes: null,
        content: (
          <>
            <Head section="experience" />
            <Timeline entries={experience} />
          </>
        ),
      },
      {
        id: "background",
        section: "experience",
        notes: null,
        content: (
          <>
            <Head section="experience" />
            <div className="slide-groups">
              {(
                [
                  ["cv.education", education],
                  ["cv.before", [beforeSoftware]],
                ] as const
              ).map(([heading, entries]) => (
                <div key={heading}>
                  <h2 lang={labels} className="slide-eyebrow">
                    {t(heading)}
                  </h2>
                  <Timeline entries={entries} />
                </div>
              ))}
              <div>
                <h2 lang={labels} className="slide-eyebrow">
                  {t("cv.authorization")}
                </h2>
                <p className="slide-note prose-cjk">
                  {t("cv.authorization.text")}
                </p>
              </div>
            </div>
          </>
        ),
      },
      {
        id: "skills",
        section: "skills",
        notes: null,
        content: (
          <>
            <Head section="skills" />
            <dl className="slide-skills">
              {skills.map((s) => (
                <div key={s.id}>
                  <dt>{s.name}</dt>
                  <dd className="prose-cjk">
                    {t(s.where, { count: YEARS, languages: LIVE.length })}
                  </dd>
                </div>
              ))}
            </dl>
          </>
        ),
      },
      {
        id: "cases",
        section: "cases",
        notes: null,
        content: (
          <>
            <Head section="cases" />
            <ul className="slide-cases">
              {CASES.map((study) => (
                <li key={study.slug}>
                  <Link to={`${casePath(locale, study.slug)}?p=1`}>
                    <span className="slide-case-title">{study.title}</span>
                    <span className="slide-case-lede prose-cjk">
                      {t(`case.${study.slug}.lede` as MessageKey)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ),
      },
    ],
    [t, labels, locale]
  )

  const exit = useCallback(() => {
    if (document.fullscreenElement)
      void document.exitFullscreen().catch(() => undefined)
    void navigate(pathOf(locale))
  }, [navigate, locale])

  return (
    <main className="deck-page">
      <Deck
        label={t("present.title", { name: site.name })}
        target="overview"
        slides={slides}
        onExit={exit}
      />
    </main>
  )
}
