import { describe, expect, it } from "vitest"

import {
  keysFor,
  pick,
  type PageElement,
  patternsOf,
  plain,
  spoken,
} from "./pick"

const MESSAGES = {
  "nav.contact": "Contact",
  "footer.contact": "Contact",
  "hero.title": "Hello, I'm {name}",
  "projects.count": "{count} projects",
  "case.fovea.why.body": "First (paragraph).\n\nSecond  one,\nwith a break",
  "meta.separator": "{left} · {right}",
  "intro.enter": "Enter",
}
const PATTERNS = patternsOf(MESSAGES)

/** A stand-in for a DOM element: its children, text or elements, and its attributes */
function element(
  children: readonly (string | PageElement)[],
  attributes: Readonly<Record<string, string>> = {}
): PageElement {
  const childNodes = children.map((child) =>
    typeof child === "string" ? { nodeType: 3, textContent: child } : child
  )
  const self: PageElement & { parentElement: PageElement | null } = {
    nodeType: 1,
    get textContent() {
      return childNodes.map((node) => node.textContent ?? "").join("")
    },
    childNodes,
    parentElement: null,
    getAttribute: (name) => attributes[name] ?? null,
  }
  for (const child of children) {
    if (typeof child !== "string") {
      ;(child as { parentElement: PageElement | null }).parentElement = self
    }
  }
  return self
}

describe("keysFor", () => {
  it("finds every key whose text reads the same, each once", () => {
    expect(keysFor("Contact", PATTERNS)).toEqual([
      "nav.contact",
      "footer.contact",
    ])
    expect(keysFor("Contacts", PATTERNS)).toEqual([])
  })

  it("reads a placeholder as any text", () => {
    expect(keysFor("Hello, I'm Alan", PATTERNS)).toEqual(["hero.title"])
    expect(keysFor("12 projects", PATTERNS)).toEqual(["projects.count"])
    expect(keysFor("Hello, I'm", PATTERNS)).toEqual([])
  })

  it("matches each paragraph on its own, with white space read as one space", () => {
    expect(keysFor("First (paragraph).", PATTERNS)).toEqual([
      "case.fovea.why.body",
    ])
    expect(keysFor(" Second one, with\u{a0}a break ", PATTERNS)).toEqual([
      "case.fovea.why.body",
    ])
    expect(keysFor("First (paragraph). Second one,", PATTERNS)).toEqual([])
  })

  it("skips a message of placeholders and marks alone, which would read any text", () => {
    expect(PATTERNS.some(({ key }) => key === "meta.separator")).toBe(false)
    expect(keysFor("Left · Right", PATTERNS)).toEqual([])
    expect(keysFor("", PATTERNS)).toEqual([])
    expect(plain("  a \n\t b ")).toBe("a b")
  })
})

describe("pick", () => {
  it("takes the element clicked when its text is a message", () => {
    const link = element(["Contact"])
    element([link, " · ", element(["2026"])])
    expect(pick(link, PATTERNS)).toEqual({
      element: link,
      keys: ["nav.contact", "footer.contact"],
    })
  })

  it("goes up to the parent whose text reads as a message", () => {
    const name = element(["Alan"])
    const title = element(["Hello, I'm ", name])
    element([title])
    expect(pick(name, PATTERNS)).toEqual({
      element: title,
      keys: ["hero.title"],
    })
  })

  it("leaves out an animation's twin that is hidden from assistive technology", () => {
    const twin = element(["Enter"], { "aria-hidden": "true" })
    const roll = element(["Enter", twin])
    const button = element([element([roll])])
    expect(spoken(button)).toBe("Enter")
    expect(pick(roll, PATTERNS)?.element).toBe(roll)
    // A click on the twin itself is a click on the text it shows
    expect(pick(twin, PATTERNS)?.element).toBe(twin)
  })

  it("stops a few levels up, and finds nothing in text no message holds", () => {
    const deep = element(["12"])
    let outer = deep
    for (let i = 0; i < 4; i++) outer = element([outer])
    element([outer, " projects"])
    expect(pick(deep, PATTERNS)).toBeNull()
    expect(pick(element(["Alan Chen"]), PATTERNS)).toBeNull()
  })
})
