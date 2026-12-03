import { X } from "lucide-react"
import { useEffect, useRef, type ReactNode } from "react"

import { type MessageKey, useI18n } from "@/i18n/i18n"
import { LIVE } from "@/i18n/locales"

import { wireCard } from "./card"
import {
  type Entry,
  YEARS,
  beforeSoftware,
  education,
  experience,
  skills,
  yearsOf,
} from "./cv"

/**
 * One fact on the line and the card it opens (card.ts). The card is a native popover in the prerendered page, hidden
 * until opened, so a click opens it before the page hydrates and find-in-page reaches it once open. The separator
 * before the fact belongs to it, so a narrow line wraps "/ Python" together.
 */
function Fact({
  id,
  label,
  sep,
  children,
}: {
  id: string
  label: string
  sep?: string
  children: ReactNode
}) {
  const { t } = useI18n()
  const fact = useRef<HTMLButtonElement>(null)
  const card = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const f = fact.current
    const c = card.current
    return f && c ? wireCard(f, c) : undefined
  }, [])
  const target = `cv-${id}`
  return (
    <div className="cv-item">
      {sep && (
        <span aria-hidden className="cv-sep">
          {sep}
        </span>
      )}
      <button
        ref={fact}
        type="button"
        popoverTarget={target}
        className="cv-fact"
      >
        {label}
      </button>
      <div ref={card} id={target} popover="auto" className="cv-card">
        <button
          type="button"
          popoverTarget={target}
          popoverTargetAction="hide"
          aria-label={t("cv.close")}
          className="cv-close pressable"
        >
          <X aria-hidden className="size-3.5" />
        </button>
        {children}
      </div>
    </div>
  )
}

function Heading({ text }: { text: string }) {
  const { labels } = useI18n()
  return (
    <h2 lang={labels} className="cv-heading">
      {text}
    </h2>
  )
}

function Timeline({
  heading,
  entries,
}: {
  heading: MessageKey
  entries: readonly Entry[]
}) {
  const { t } = useI18n()
  return (
    <div className="cv-group">
      <Heading text={t(heading)} />
      <ol className="cv-timeline">
        {entries.map((e) => (
          <li key={e.text}>
            <span className="cv-years">{yearsOf(e.period, t("cv.now"))}</span>
            <span>{t(e.text)}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

/**
 * The hero's CV (docs/cv-site-design.md §10): the positioning line, then the facts a recruiter reads in seconds. Each
 * fact opens a card with the rest: the years open the timeline, each skill where it was used, the place the work
 * authorization.
 */
export function HeroCv() {
  const { t } = useI18n()
  return (
    <div className="animate-rise mt-8 [--rise-delay:200ms]">
      <p className="text-xl font-medium text-pretty sm:text-2xl">
        {t("cv.positioning")}
      </p>
      <div className="cv-line mt-4">
        <Fact id="years" label={t("cv.years", { count: YEARS })}>
          <Timeline heading="cv.experience" entries={experience} />
          <Timeline heading="cv.education" entries={education} />
          <Timeline heading="cv.before" entries={[beforeSoftware]} />
        </Fact>
        {skills.map((s, i) => (
          <Fact key={s.id} id={s.id} label={s.name} sep={i ? "/" : "·"}>
            <div className="cv-group">
              <Heading text={s.name} />
              <p>{t(s.where, { count: YEARS, languages: LIVE.length })}</p>
            </div>
          </Fact>
        ))}
      </div>
      <div className="cv-line mt-1">
        <Fact id="where" label={`${t("cv.place")} · ${t("cv.remote")}`}>
          <div className="cv-group">
            <Heading text={t("cv.authorization")} />
            <p>{t("cv.authorization.text")}</p>
          </div>
        </Fact>
      </div>
    </div>
  )
}
