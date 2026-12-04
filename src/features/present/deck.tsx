import { ChevronLeft, ChevronRight, Maximize, X } from "lucide-react"
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { useSearchParams } from "react-router"

import { useHydrated } from "@/hooks/use-hydrated"
import { useI18n } from "@/i18n/i18n"
import { pad } from "@/lib/format"
import { site } from "@/site"

import { type Press, moveFor, sectionStarts, slideFrom } from "./moves"

export interface DeckSlide {
  id: string
  /** The numbered section it belongs to, which number keys jump to; null for a cover */
  section: string | null
  content: ReactNode
}

/** Whether a key belongs to what has focus: Space and Enter press a focused button or follow a link */
const focusOwns = (event: KeyboardEvent) =>
  (event.key === " " || event.key === "Enter") &&
  event.target instanceof HTMLElement &&
  event.target.closest("button, a") !== null

function toggleFullscreen(target: HTMLElement | null) {
  const leave = document.fullscreenElement !== null
  const done = leave
    ? document.exitFullscreen()
    : target?.requestFullscreen({ navigationUI: "hide" })
  // Refused (an embedding frame without permission, say): the deck stays in the window and works the same
  void done?.catch(() => undefined)
}

interface DeckProps {
  label: string
  slides: readonly DeckSlide[]
  onExit: () => void
}

/**
 * A deck of slides on a fixed 16:9 canvas that scales to the window (docs/cv-site-design.md §3). The address keeps
 * the slide as `?p=N`, so a reload or a shared link opens the same one; moving replaces the entry rather than adding
 * one, so Back leaves the deck instead of stepping through it. Keys: arrows, Space and Page Up/Down move, Home and End
 * go to the ends, number keys jump to a section, F toggles full screen, Esc leaves.
 *
 * The prerendered HTML shows the first slide, so hydration matches it; once hydrated the deck mounts again on the slide
 * the address names.
 */
export function Deck(props: DeckProps) {
  const hydrated = useHydrated()
  const [params] = useSearchParams()
  return (
    <DeckView
      key={hydrated ? "live" : "prerendered"}
      start={hydrated ? slideFrom(params.get("p"), props.slides.length) : 0}
      {...props}
    />
  )
}

/**
 * The slide lives in state and a ref, not only in the address: the address catches up a render later, and a second
 * key pressed before then must move on from where the first one went
 */
function DeckView({
  label,
  slides,
  onExit,
  start,
}: DeckProps & { start: number }) {
  const { t, labels } = useI18n()
  const [, setParams] = useSearchParams()
  const root = useRef<HTMLDivElement>(null)
  const total = slides.length
  const [at, setAt] = useState(start)
  const current = useRef(start)
  const starts = useMemo(
    () => sectionStarts(slides.map((s) => s.section)),
    [slides]
  )

  const go = useCallback(
    (to: number) => {
      const next = Math.min(Math.max(to, 0), total - 1)
      current.current = next
      setAt(next)
      setParams(
        (prev) => {
          const params = new URLSearchParams(prev)
          params.set("p", String(next + 1))
          return params
        },
        { replace: true, preventScrollReset: true }
      )
    },
    [setParams, total]
  )

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || focusOwns(event)) return
      const move = moveFor(event as Press, current.current, total, starts)
      if (!move) return
      event.preventDefault()
      if (move.kind === "go") go(move.to)
      else if (move.kind === "exit") onExit()
      else toggleFullscreen(root.current)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [total, starts, onExit, go])

  const slide = slides[at]!
  const count = t("present.slide", { n: at + 1, total })

  return (
    <div ref={root} className="deck" aria-label={label} role="region">
      <div className="deck-stage">
        <div className="deck-frame">
          <section key={slide.id} className="slide" aria-label={count}>
            {slide.content}
            <p aria-hidden className="slide-foot">
              <span>{site.name}</span>
              <span className="tabular-nums">
                {pad(at + 1)} / {pad(total)}
              </span>
            </p>
          </section>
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
