import {
  ChevronLeft,
  ChevronRight,
  Maximize,
  NotebookText,
  Printer,
  X,
} from "lucide-react"
import { useEffect, useRef } from "react"
import { createPortal } from "react-dom"
import { useSearchParams } from "react-router"

import { track } from "@/features/tracking/beacon"
import { useHydrated } from "@/hooks/use-hydrated"
import { useI18n } from "@/i18n/i18n"

import {
  Canvas,
  type DeckSlide,
  SPEAKER,
  useDeckKeys,
  useSlide,
} from "./deck-parts"
import { type Move, slideFrom } from "./moves"
import { SpeakerView } from "./speaker-view"

export type { DeckSlide } from "./deck-parts"

function toggleFullscreen(target: HTMLElement | null) {
  const leave = document.fullscreenElement !== null
  const done = leave
    ? document.exitFullscreen()
    : target?.requestFullscreen({ navigationUI: "hide" })
  // Refused (an embedding frame without permission, say): the deck stays in the window and works the same
  void done?.catch(() => undefined)
}

/** Opens this deck's speaker view in a window of its own, on the slide this one shows */
function openSpeaker(at: number) {
  const url = new URL(location.href)
  url.searchParams.set("p", String(at + 1))
  url.searchParams.set(SPEAKER.key, SPEAKER.value)
  window.open(
    url,
    `speaker ${location.pathname}`,
    "popup,width=1280,height=800"
  )
}

interface DeckProps {
  label: string
  /** What the `present` beacon names: the case's slug, or `overview` */
  target: string
  slides: readonly DeckSlide[]
  onExit: () => void
}

/**
 * A deck of slides on a fixed 16:9 canvas that scales to the window (docs/cv-site-design.md §3). The address keeps
 * the slide as `?p=N`, so a reload or a shared link opens the same one; moving replaces the entry rather than adding
 * one, so Back leaves the deck instead of stepping through it. Keys: arrows, Space and Page Up/Down move, Home and End
 * go to the ends, number keys jump to a section, F toggles full screen, P opens the speaker view, Esc leaves. Printing
 * gives every slide, one to a page. With
 * `?view=speaker` the same deck is the speaker view, kept in step over a BroadcastChannel (deck-parts.tsx).
 *
 * The prerendered HTML shows the first slide, so hydration matches it; once hydrated the deck mounts again on the slide
 * the address names.
 */
export function Deck(props: DeckProps) {
  const hydrated = useHydrated()
  const [params] = useSearchParams()
  const start = hydrated ? slideFrom(params.get("p"), props.slides.length) : 0
  const speaker = params.get(SPEAKER.key) === SPEAKER.value
  // The audience's window counts a start; the speaker's is the same talk
  useEffect(() => {
    if (hydrated && !speaker) track("present", { target: props.target })
  }, [hydrated, speaker, props.target])
  if (hydrated && speaker) return <SpeakerView start={start} {...props} />
  return (
    <>
      <AudienceView
        key={hydrated ? "live" : "prerendered"}
        start={start}
        {...props}
      />
      {hydrated && <PrintCopy slides={props.slides} />}
    </>
  )
}

/**
 * Every slide, one to a printed page of 1920×1080 (present.css), so printing the deck, or saving it as PDF from the
 * print dialog, gives the whole talk in vector text. Hidden on screen; a direct child of <body>, so the print styles
 * can leave out everything else on the page, the case behind the dialog included.
 */
function PrintCopy({ slides }: { slides: readonly DeckSlide[] }) {
  return createPortal(
    <div className="deck-print" aria-hidden>
      {slides.map((slide, i) => (
        <div key={slide.id} className="deck-sheet">
          <div className="deck-frame">
            <Canvas slide={slide} at={i} total={slides.length} />
          </div>
        </div>
      ))}
    </div>,
    document.body
  )
}

function AudienceView({
  label,
  slides,
  onExit,
  start,
}: DeckProps & { start: number }) {
  const { t, labels } = useI18n()
  const root = useRef<HTMLDivElement>(null)
  const total = slides.length
  const { at, current, go } = useSlide(total, start)
  useDeckKeys(slides, current, go, (move: Exclude<Move, { kind: "go" }>) => {
    if (move.kind === "exit") onExit()
    else if (move.kind === "fullscreen") toggleFullscreen(root.current)
    else openSpeaker(current.current)
  })

  const slide = slides[at]!
  const count = t("present.slide", { n: at + 1, total })

  return (
    <div ref={root} className="deck" aria-label={label} role="region">
      <div className="deck-stage">
        <div className="deck-frame">
          <Canvas
            key={slide.id}
            slide={slide}
            at={at}
            total={total}
            label={count}
          />
        </div>
      </div>
      <div className="deck-bar">
        <p lang={labels} className="deck-keys">
          {t("present.keys")}
        </p>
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
            aria-label={t("present.speaker")}
            onClick={() => openSpeaker(current.current)}
          >
            <NotebookText aria-hidden className="size-4" />
          </button>
          <button
            type="button"
            className="deck-button pressable"
            aria-label={t("present.print")}
            onClick={() => window.print()}
          >
            <Printer aria-hidden className="size-4" />
          </button>
          <button
            type="button"
            className="deck-button pressable"
            aria-label={t("present.fullscreen")}
            onClick={() => toggleFullscreen(root.current)}
          >
            <Maximize aria-hidden className="size-4" />
          </button>
          <button
            type="button"
            className="deck-button pressable"
            aria-label={t("present.exit")}
            onClick={onExit}
          >
            <X aria-hidden className="size-4" />
          </button>
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        {count}
      </p>
    </div>
  )
}
