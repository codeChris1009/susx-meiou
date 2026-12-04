import { Presentation } from "lucide-react"
import { useCallback, useEffect, useMemo, useRef } from "react"
import { useSearchParams } from "react-router"

import { Roll, actionVariants } from "@/components/action"
import type { CaseStudy } from "@/features/cases/case"
import { useHydrated } from "@/hooks/use-hydrated"
import { type MessageKey, useI18n } from "@/i18n/i18n"
import { displayUrl, pad } from "@/lib/format"

import { type CaseSlide, caseSlides } from "./case-slides"
import { Deck, type DeckSlide } from "./deck"
import { SPEAKER } from "./deck-parts"

function Head({
  study,
  slide,
}: {
  study: CaseStudy
  slide: Exclude<CaseSlide, { kind: "cover" }>
}) {
  const { t } = useI18n()
  const no = study.chapters.indexOf(slide.chapter) + 1
  return (
    <header className="slide-head">
      {/* Chapter names are the page's own words in every language, not labels */}
      <p className="slide-eyebrow">
        <span className="tabular-nums">{pad(no)}</span>
        {t(`study.chapter.${slide.chapter}` as MessageKey)}
        {slide.kind === "text" && slide.parts > 1 && (
          <span className="slide-part tabular-nums">
            {slide.part} / {slide.parts}
          </span>
        )}
      </p>
      <p className="slide-context">{study.title}</p>
    </header>
  )
}

function SlideBody({ study, slide }: { study: CaseStudy; slide: CaseSlide }) {
  const { t, labels } = useI18n()
  const key = (rest: string) => `case.${study.slug}.${rest}` as MessageKey
  switch (slide.kind) {
    case "cover":
      return (
        <div className="slide-cover">
          <p lang={labels} className="slide-eyebrow">
            {t("study.label")}
          </p>
          <h2 className="slide-title display-cjk">{study.title}</h2>
          <p className="slide-lede prose-cjk">{t(key("lede"))}</p>
          <ul className="slide-stack">
            {study.stack.map((tool) => (
              <li key={tool}>{tool}</li>
            ))}
          </ul>
          <p className="slide-url">{displayUrl(study.url)}</p>
        </div>
      )
    case "text":
      return (
        <>
          <Head study={study} slide={slide} />
          <p
            className="slide-text prose-cjk"
            data-short={slide.short ? "" : undefined}
          >
            {slide.text}
          </p>
        </>
      )
    case "diagram":
      return (
        <>
          <Head study={study} slide={slide} />
          <div className="slide-diagram" aria-label={t("study.diagram")}>
            {study.architecture.map((lane) => (
              <div key={lane.id} className="slide-lane">
                <p>{t(key(`lane.${lane.id}`))}</p>
                <ol>
                  {lane.nodes.map((node, i) => (
                    <li key={`${node}-${i}`}>{node}</li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </>
      )
    case "decision": {
      const part = (name: string) => t(key(`decisions.${slide.n}.${name}`))
      return (
        <>
          <Head study={study} slide={slide} />
          <div className="slide-decision">
            <p lang={labels} className="slide-eyebrow">
              {t("present.decision", { n: slide.n, total: study.decisions })}
            </p>
            <p className="slide-chose prose-cjk">{part("chose")}</p>
            <dl>
              <dt lang={labels}>{t("study.gaveUp")}</dt>
              <dd>{part("gaveUp")}</dd>
              <dt lang={labels}>{t("study.why")}</dt>
              <dd>{part("why")}</dd>
            </dl>
          </div>
        </>
      )
    }
  }
}

/** The case as slides, in a modal dialog over its page: the page stays where it was, inert, until the deck closes */
function CaseDialog({
  study,
  onExit,
}: {
  study: CaseStudy
  onExit: () => void
}) {
  const { t } = useI18n()
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  const slides = useMemo<DeckSlide[]>(() => {
    const read = (key: string) => t(key as MessageKey)
    return caseSlides(study, read).map((slide, i) => ({
      id: `${slide.kind}-${i}`,
      section: slide.chapter,
      content: <SlideBody study={study} slide={slide} />,
      // A chapter's notes go with each of its slides; the cover has none
      notes:
        slide.chapter &&
        t(`case.${study.slug}.${slide.chapter}.notes` as MessageKey),
    }))
  }, [study, t])
  const label = `${t("present.open")}: ${study.title}`
  return (
    <dialog
      ref={dialog}
      className="deck-dialog"
      aria-label={label}
      // Esc is the deck's (it may first leave full screen); the dialog never closes itself behind the address's back
      onCancel={(event) => {
        event.preventDefault()
        onExit()
      }}
    >
      <Deck label={label} target={study.slug} slides={slides} onExit={onExit} />
    </dialog>
  )
}

/**
 * The case page's Present button and the deck it opens (docs/cv-site-design.md §3). The deck is open while the
 * address has `?p=N`, so a link with it opens the case straight into its slides. It mounts only after hydration: the
 * prerendered page never has a query.
 */
export function PresentCase({ study }: { study: CaseStudy }) {
  const { t, labels } = useI18n()
  const [params, setParams] = useSearchParams()
  const hydrated = useHydrated()
  const button = useRef<HTMLButtonElement>(null)
  const open = hydrated && params.has("p")
  const exit = useCallback(() => {
    if (document.fullscreenElement)
      void document.exitFullscreen().catch(() => undefined)
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete("p")
        next.delete(SPEAKER.key)
        return next
      },
      { replace: true, preventScrollReset: true }
    )
  }, [setParams])
  // Focus returns to Present once the dialog has gone: while it is open, the page behind it is inert
  const wasOpen = useRef(false)
  useEffect(() => {
    if (wasOpen.current && !open) button.current?.focus()
    wasOpen.current = open
  }, [open])

  return (
    <>
      <button
        ref={button}
        type="button"
        lang={labels}
        className={actionVariants({ tone: "outline" })}
        onClick={() =>
          setParams(
            (prev) => {
              const next = new URLSearchParams(prev)
              next.set("p", "1")
              return next
            },
            { replace: true, preventScrollReset: true }
          )
        }
      >
        <Presentation aria-hidden className="size-3.5" />
        <Roll>{t("present.open")}</Roll>
      </button>
      {open && <CaseDialog study={study} onExit={exit} />}
    </>
  )
}
