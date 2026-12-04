/**
 * How a deck moves (docs/cv-site-design.md §3): which slide an address opens, and what each key does. Pure, so the
 * keys are tested without a browser; deck.tsx wires them to the page.
 */

/** What a key asks of the deck */
export type Move =
  | { kind: "go"; to: number }
  | { kind: "exit" }
  | { kind: "fullscreen" }
  | { kind: "speaker" }

/** The key as a keydown event reports it */
export interface Press {
  key: string
  shiftKey: boolean
  altKey: boolean
  ctrlKey: boolean
  metaKey: boolean
}

/** The slide `?p=N` names, counted from one; a missing or unreadable number opens the first, a large one the last */
export function slideFrom(param: string | null, total: number): number {
  const n = Number(param)
  if (!param || !Number.isInteger(n)) return 0
  return Math.min(Math.max(n - 1, 0), total - 1)
}

/**
 * Where each numbered section starts, in order: number key 1 jumps to the first, as the slides number their
 * sections. A slide with no section (a cover) belongs to none
 */
export function sectionStarts(sections: readonly (string | null)[]): number[] {
  const seen = new Set<string>()
  const starts: number[] = []
  sections.forEach((section, i) => {
    if (section === null || seen.has(section)) return
    seen.add(section)
    starts.push(i)
  })
  return starts
}

/**
 * The move a key makes from slide `at`, or null for a key the deck leaves alone. Keys held with Ctrl, Alt or Meta stay
 * the browser's (Cmd+R, Alt+Left); Shift only turns Space backwards
 */
export function moveFor(
  press: Press,
  at: number,
  total: number,
  starts: readonly number[]
): Move | null {
  if (press.altKey || press.ctrlKey || press.metaKey) return null
  const go = (to: number) =>
    ({ kind: "go", to: Math.min(Math.max(to, 0), total - 1) }) as const
  switch (press.key) {
    case "ArrowRight":
    case "ArrowDown":
    case "PageDown":
      return go(at + 1)
    case "ArrowLeft":
    case "ArrowUp":
    case "PageUp":
      return go(at - 1)
    case " ":
      return go(press.shiftKey ? at - 1 : at + 1)
    case "Home":
      return go(0)
    case "End":
      return go(total - 1)
    case "Escape":
      return { kind: "exit" }
    case "f":
    case "F":
      return { kind: "fullscreen" }
    case "p":
    case "P":
      return { kind: "speaker" }
  }
  if (/^[1-9]$/.test(press.key)) {
    const start = starts[Number(press.key) - 1]
    return start === undefined ? null : go(start)
  }
  return null
}
