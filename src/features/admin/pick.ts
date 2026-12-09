/**
 * Which message keys a piece of the page came from, for the edit mode (docs/cv-site-design.md §7, 編輯模式): a click
 * gives an element, and the page's messages as shown give the keys whose text reads the same. A placeholder stands
 * for any text, as t() fills it in; a message with blank lines is set as one paragraph per part (paragraphs in
 * features/cases/case.ts), so each part matches on its own.
 */
import { paragraphs } from "@/features/cases/case"

/** Text as compared: each run of white space, the no-break space among them, as one space, and the ends trimmed */
export const plain = (text: string) => text.replace(/\s+/g, " ").trim()

/** One message, or one paragraph of it, as a pattern of the whole text an element may hold */
export interface Pattern {
  readonly key: string
  readonly pattern: RegExp
}

const PLACEHOLDER = /\{\w+\}/
const SPECIAL = /[.*+?^${}()|[\]\\]/g
/** A part needs a letter or digit of its own: one made of placeholders and marks alone would read any text */
const WORDS = /[\p{L}\p{N}]/u

export function patternsOf(
  messages: Readonly<Record<string, string>>
): Pattern[] {
  return Object.entries(messages).flatMap(([key, text]) =>
    paragraphs(text).flatMap((part) => {
      const pieces = plain(part).split(PLACEHOLDER)
      if (!WORDS.test(pieces.join(""))) return []
      const source = pieces
        .map((piece) => piece.replace(SPECIAL, "\\$&"))
        .join(".+?")
      return [{ key, pattern: new RegExp(`^${source}$`, "u") }]
    })
  )
}

/** The keys whose text reads `seen`, each once, in the messages' order */
export function keysFor(seen: string, patterns: readonly Pattern[]): string[] {
  const text = plain(seen)
  if (text === "") return []
  return [
    ...new Set(
      patterns.filter(({ pattern }) => pattern.test(text)).map(({ key }) => key)
    ),
  ]
}

/** As much of the DOM as the lookup reads, so the tests can stand in for the page */
interface PageNode {
  readonly nodeType: number
  readonly textContent: string | null
}
export interface PageElement extends PageNode {
  readonly childNodes: ArrayLike<PageNode>
  readonly parentElement: PageElement | null
  getAttribute(name: string): string | null
}

const ELEMENT_NODE = 1
const TEXT_NODE = 3

const hidden = (element: PageElement) =>
  element.getAttribute("aria-hidden") === "true"

/** An element's text as read aloud: without what it hides from assistive technology, such as an animation's twin */
export function spoken(element: PageElement): string {
  return Array.from(element.childNodes, (node) => {
    if (node.nodeType === TEXT_NODE) return node.textContent ?? ""
    if (node.nodeType !== ELEMENT_NODE) return ""
    const child = node as PageElement
    return hidden(child) ? "" : spoken(child)
  }).join("")
}

/** How far up from the element clicked the lookup goes: past a link's or a button's inner spans, not to a section */
const DEPTH = 4

/**
 * The keys of the text clicked, and the element that holds it: the element clicked, or the nearest of its parents
 * whose text reads as a message. An element hidden from assistive technology still counts by all its text, since a
 * click on it is a click on what it shows
 */
export function pick(
  target: PageElement,
  patterns: readonly Pattern[]
): { readonly element: PageElement; readonly keys: string[] } | null {
  let element: PageElement | null = target
  for (let depth = 0; element && depth < DEPTH; depth++) {
    const text = hidden(element) ? (element.textContent ?? "") : spoken(element)
    const keys = keysFor(text, patterns)
    if (keys.length > 0) return { element, keys }
    element = element.parentElement
  }
  return null
}
