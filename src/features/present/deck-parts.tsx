import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useEffectEvent,
  useState,
} from "react"
import { useSearchParams } from "react-router"

import { pad } from "@/lib/format"
import { site } from "@/site"

import { type Move, type Press, moveFor, sectionStarts } from "./moves"

/** The pieces the audience's deck (deck.tsx) and the speaker view (speaker-view.tsx) share */

export interface DeckSlide {
  id: string
  /** The numbered section it belongs to, which number keys jump to; null for a cover */
  section: string | null
  content: ReactNode
  /** What the speaker says over it, shown only in the speaker view */
  notes: string | null
}

/** The query that opens a deck as its speaker view */
export const SPEAKER = { key: "view", value: "speaker" } as const

/** One slide on its 1920×1080 canvas, with the name and the count every slide carries */
export function Canvas({
  slide,
  at,
  total,
  label,
}: {
  slide: DeckSlide
  at: number
  total: number
  /** Names the slide for a screen reader; without it the canvas is a preview, hidden from one */
  label?: string
}) {
  return (
    <section
      className="slide"
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {slide.content}
      <p aria-hidden className="slide-foot">
        <span>{site.name}</span>
        <span className="tabular-nums">
          {pad(at + 1)} / {pad(total)}
        </span>
      </p>
    </section>
  )
}

/** A message on a deck's channel: the slide one window moved to */
const isMove = (data: unknown): data is { at: number } =>
  typeof data === "object" &&
  data !== null &&
  "at" in data &&
  Number.isInteger(data.at)

/**
 * The slide a window shows. It lives in state and a ref, not only in the address: the address catches up a render
 * later, and a second key pressed before then must move on from where the first one went. Every window showing the
 * same deck (the audience's and the speaker's) shares a BroadcastChannel named after the page, so a move in either
 * moves both; a move that arrives is shown without being sent on again.
 */
export function useSlide(total: number, start: number) {
  const [, setParams] = useSearchParams()
  const [at, setAt] = useState(start)
  const current = useRef(start)
  const channel = useRef<BroadcastChannel | null>(null)

  const show = useCallback(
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
      return next
    },
    [setParams, total]
  )

  useEffect(() => {
    const deck = new BroadcastChannel(`deck ${location.pathname}`)
    deck.onmessage = (event: MessageEvent<unknown>) => {
      if (isMove(event.data)) show(event.data.at)
    }
    channel.current = deck
    return () => {
      channel.current = null
      deck.close()
    }
  }, [show])

  const go = useCallback(
    (to: number) => channel.current?.postMessage({ at: show(to) }),
    [show]
  )

  return { at, current, go }
}

/** Whether a key belongs to what has focus: Space and Enter press a focused button or follow a link */
const focusOwns = (event: KeyboardEvent) =>
  (event.key === " " || event.key === "Enter") &&
  event.target instanceof HTMLElement &&
  event.target.closest("button, a") !== null

/**
 * The deck's keys (moves.ts) on this window; `act` handles every move but going to a slide. The listener is added
 * once and always calls the latest `go` and `act`, so they need no memoizing
 */
export function useDeckKeys(
  slides: readonly DeckSlide[],
  current: { readonly current: number },
  go: (to: number) => void,
  act: (move: Exclude<Move, { kind: "go" }>) => void
) {
  const starts = useMemo(
    () => sectionStarts(slides.map((s) => s.section)),
    [slides]
  )
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || focusOwns(event)) return
    const move = moveFor(event as Press, current.current, slides.length, starts)
    if (!move) return
    event.preventDefault()
    if (move.kind === "go") go(move.to)
    else act(move)
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event)
    window.addEventListener("keydown", listen)
    return () => window.removeEventListener("keydown", listen)
  }, [])
}
