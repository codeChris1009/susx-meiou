import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  X,
} from "lucide-react"
import { useEffect, useState } from "react"

import { useI18n } from "@/i18n/i18n"

import { Canvas, type DeckSlide, useDeckKeys, useSlide } from "./deck-parts"
import type { Move } from "./moves"
import {
  type Stopwatch,
  clock,
  elapsed,
  paused,
  reset,
  resumed,
  started,
} from "./stopwatch"

/** How often the stopwatch's display catches up with the clock */
const TICK_MS = 250

/** The stopwatch, started when the speaker view opens */
function useStopwatch() {
  const [watch, setWatch] = useState<Stopwatch>(() => started(Date.now()))
  const [now, setNow] = useState(() => Date.now())
  const running = watch.since !== null
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => setNow(Date.now()), TICK_MS)
    return () => clearInterval(id)
  }, [running])
  const change = (next: (w: Stopwatch, now: number) => Stopwatch) => {
    const at = Date.now()
    setNow(at)
    setWatch((w) => next(w, at))
  }
  return {
    time: clock(elapsed(watch, now)),
    running,
    toggle: () => change(running ? paused : resumed),
    reset: () => change(reset),
  }
}

/**
 * The speaker's window (docs/cv-site-design.md §3): the slide the audience sees, the next one, its notes and a
 * stopwatch. It moves with the audience's deck both ways. Esc closes the window when P opened it; reached by its
 * address instead, it leaves the deck as the audience's would.
 */
export function SpeakerView({
  label,
  slides,
  onExit,
  start,
}: {
  label: string
  slides: readonly DeckSlide[]
  onExit: () => void
  start: number
}) {
  const { t, labels } = useI18n()
  const total = slides.length
  const { at, current, go } = useSlide(total, start)
  const watch = useStopwatch()
  const leave = () => {
    if (window.opener) window.close()
    else onExit()
  }
  // Full screen and P belong to the audience's window
  useDeckKeys(slides, current, go, (move: Exclude<Move, { kind: "go" }>) => {
    if (move.kind === "exit") leave()
  })

  const slide = slides[at]!
  const next = slides[at + 1]
  const count = t("present.slide", { n: at + 1, total })

  return (
    <div className="speaker" role="region" aria-label={t("present.speaker")}>
      <header className="speaker-bar">
        <p className="speaker-title">{label}</p>
        <div className="speaker-clock">
          <span className="tabular-nums" aria-label={t("present.elapsed")}>
            {watch.time}
          </span>
          <button
            type="button"
            className="deck-button pressable"
            aria-label={t(watch.running ? "present.pause" : "present.resume")}
            onClick={watch.toggle}
          >
            {watch.running ? (
              <Pause aria-hidden className="size-4" />
            ) : (
              <Play aria-hidden className="size-4" />
            )}
          </button>
          <button
            type="button"
            className="deck-button pressable"
            aria-label={t("present.reset")}
            onClick={watch.reset}
          >
            <RotateCcw aria-hidden className="size-4" />
          </button>
        </div>
        <div className="deck-controls">
          <button
            type="button"
            className="deck-button pressable"
            aria-label={t("present.previous")}
            disabled={at === 0}
            onClick={() => go(current.current - 1)}
          >
            <ChevronLeft aria-hidden className="size-4" />
          </button>
          <span className="deck-count tabular-nums" aria-hidden>
            {at + 1} / {total}
          </span>
          <button
            type="button"
            className="deck-button pressable"
            aria-label={t("present.next")}
            disabled={at === total - 1}
            onClick={() => go(current.current + 1)}
          >
            <ChevronRight aria-hidden className="size-4" />
          </button>
          <button
            type="button"
            className="deck-button pressable"
            aria-label={t("present.exit")}
            onClick={leave}
          >
            <X aria-hidden className="size-4" />
          </button>
        </div>
      </header>
      <div className="speaker-main">
        <section className="speaker-now">
          <h2 lang={labels} className="speaker-label">
            {t("present.now")}
          </h2>
          <div className="deck-frame">
            <Canvas
              key={slide.id}
              slide={slide}
              at={at}
              total={total}
              label={count}
            />
          </div>
        </section>
        <div className="speaker-side">
          <section>
            <h2 lang={labels} className="speaker-label">
              {t("present.upNext")}
            </h2>
            <div className="deck-frame">
              {next ? (
                <Canvas key={next.id} slide={next} at={at + 1} total={total} />
              ) : (
                <p className="speaker-end">{t("present.end")}</p>
              )}
            </div>
          </section>
          <section className="speaker-notes">
            <h2 lang={labels} className="speaker-label">
              {t("present.notes")}
            </h2>
            <p className="prose-cjk" data-empty={slide.notes ? undefined : ""}>
              {slide.notes ?? t("present.noNotes")}
            </p>
          </section>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {count}
      </p>
    </div>
  )
}
