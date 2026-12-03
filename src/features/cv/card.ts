/**
 * How a CV card opens (docs/cv-site-design.md §10). The card is a native popover its fact names as popovertarget, so a
 * click or Enter opens and pins it, and Escape, a click outside or another card closes it, all without script. This
 * adds what the browser does not: a mouse resting on the fact, or the keyboard reaching it, peeks at the card, and it
 * goes again when they leave. A click on a peeking card pins it instead of closing it.
 */

/** closed, open while the pointer or focus is on it (peek), or open until dismissed (pinned) */
export type CardState = "closed" | "peek" | "pinned"

/**
 * enter / leave: the pointer or keyboard focus arrives at, or has left, the fact and its card.
 * press: a click or Enter on the fact. dismissed: the browser closed the popover (Escape, outside, another card).
 */
export type CardEvent = "enter" | "leave" | "press" | "dismissed"

export interface Step {
  state: CardState
  /** Open or close the popover from script */
  show?: boolean
  hide?: boolean
  /** Cancel the click, so the browser's own toggle does not close a card the press means to pin */
  prevent?: boolean
}

export function step(state: CardState, event: CardEvent): Step {
  switch (event) {
    case "enter":
      return state === "closed" ? { state: "peek", show: true } : { state }
    case "leave":
      return state === "peek" ? { state: "closed", hide: true } : { state }
    case "press":
      // Closed or pinned: the browser's toggle opens or closes it. Peeking: pin it where it is
      if (state === "peek") return { state: "pinned", prevent: true }
      return { state: state === "closed" ? "pinned" : "closed" }
    case "dismissed":
      return { state: "closed" }
  }
}

/** Long enough that a pointer crossing the line on its way elsewhere opens nothing */
export const PEEK_DELAY_MS = 120
/** Long enough to move from the fact onto its card */
export const LEAVE_DELAY_MS = 200

/**
 * Wires one fact (the button) to its card (the popover). Returns the cleanup. Touch and pen skip the peek: a tap is a
 * press, and the card opens as a drawer.
 */
export function wireCard(fact: HTMLButtonElement, card: HTMLElement) {
  let state: CardState = "closed"
  let timer = 0

  const apply = (event: CardEvent) => {
    const next = step(state, event)
    state = next.state
    card.toggleAttribute("data-pinned", state === "pinned")
    if (next.show && !card.matches(":popover-open")) card.showPopover()
    if (next.hide && card.matches(":popover-open")) card.hidePopover()
    return next
  }
  const later = (event: CardEvent, ms: number) => {
    window.clearTimeout(timer)
    timer = window.setTimeout(() => apply(event), ms)
  }

  const onPointerEnter = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return
    // Back on the fact or onto its card while peeking: stay; otherwise peek after a beat
    if (state === "peek") window.clearTimeout(timer)
    else later("enter", PEEK_DELAY_MS)
  }
  const onPointerLeave = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return
    later("leave", LEAVE_DELAY_MS)
  }
  // Keyboard focus peeks at once; a mouse click also focuses the button, but is a press, not a peek
  const onFocusIn = () => {
    if (fact.matches(":focus-visible")) apply("enter")
  }
  const onFocusOut = (e: FocusEvent) => {
    const to = e.relatedTarget
    if (to instanceof Node && (fact.contains(to) || card.contains(to))) return
    apply("leave")
  }
  const onClick = (e: MouseEvent) => {
    window.clearTimeout(timer)
    if (apply("press").prevent) e.preventDefault()
  }
  const onToggle = (e: Event) => {
    if ((e as ToggleEvent).newState === "closed") apply("dismissed")
  }

  for (const el of [fact, card]) {
    el.addEventListener("pointerenter", onPointerEnter)
    el.addEventListener("pointerleave", onPointerLeave)
    el.addEventListener("focusout", onFocusOut)
  }
  fact.addEventListener("focusin", onFocusIn)
  fact.addEventListener("click", onClick)
  card.addEventListener("toggle", onToggle)

  return () => {
    window.clearTimeout(timer)
    for (const el of [fact, card]) {
      el.removeEventListener("pointerenter", onPointerEnter)
      el.removeEventListener("pointerleave", onPointerLeave)
      el.removeEventListener("focusout", onFocusOut)
    }
    fact.removeEventListener("focusin", onFocusIn)
    fact.removeEventListener("click", onClick)
    card.removeEventListener("toggle", onToggle)
  }
}
