import { useEffect, useState, useSyncExternalStore } from "react"

import { Roll, actionVariants } from "@/components/action"
import { SECTION, href } from "@/sections"

import { notice } from "./notice"

const quiet = actionVariants({ tone: "quiet", className: "-mx-2.5 h-8" })

const hashListeners = new Set<() => void>()

function subscribeToHash(change: () => void) {
  hashListeners.add(change)
  addEventListener("hashchange", change)
  return () => {
    hashListeners.delete(change)
    removeEventListener("hashchange", change)
  }
}

const linkedHere = () => location.hash === href(SECTION.privacy)

/** Take `#privacy` off the address. replaceState fires no hashchange, so the subscribers are told here */
function unlink() {
  history.replaceState(history.state, "", location.pathname + location.search)
  hashListeners.forEach((change) => change())
}

/**
 * Whether the notice is open. It starts closed; the footer's button opens it, and so does any link to `#privacy`,
 * on arrival or later. Before the page runs (a prerender) it is closed, which is also how it first renders.
 */
export function usePrivacyNotice() {
  const linked = useSyncExternalStore(subscribeToHash, linkedHere, () => false)
  const [opened, setOpened] = useState(false)
  const shown = opened || linked

  useEffect(() => {
    if (linked) document.getElementById(SECTION.privacy)?.scrollIntoView()
  }, [linked])

  const close = () => {
    if (linkedHere()) unlink()
    setOpened(false)
  }
  return { shown, close, toggle: () => (shown ? close() : setOpened(true)) }
}

/** The footer column: the gist in one line, and the button that opens the whole notice below the columns */
export function PrivacySummary({
  shown,
  onToggle,
}: {
  shown: boolean
  onToggle: () => void
}) {
  return (
    <>
      <p className="prose-cjk max-w-xs text-sm text-pretty text-muted-foreground">
        {notice.summary}
      </p>
      <button
        type="button"
        aria-expanded={shown}
        aria-controls={SECTION.privacy}
        onClick={onToggle}
        className={quiet}
      >
        <Roll>{shown ? notice.close : notice.open}</Roll>
      </button>
    </>
  )
}

/**
 * The whole notice. It is always in the page, hidden until opened, so a prerendered page carries it and find-in-page
 * reaches it once open.
 */
export function PrivacyPanel({
  shown,
  onClose,
}: {
  shown: boolean
  onClose: () => void
}) {
  return (
    <section
      id={SECTION.privacy}
      lang="en"
      hidden={!shown}
      aria-labelledby={`${SECTION.privacy}-title`}
      className="mt-16 border-t pt-12"
    >
      <h2
        id={`${SECTION.privacy}-title`}
        className="text-[0.6875rem] tracking-[0.26em] text-muted-foreground uppercase"
      >
        {notice.title}
      </h2>
      <div className="mt-8 grid gap-x-12 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {notice.sections.map((section) => (
          <div key={section.heading}>
            <h3 className="text-sm font-medium">{section.heading}</h3>
            {section.paragraphs.map((paragraph) => (
              <p
                key={paragraph}
                className="mt-3 max-w-prose text-sm text-pretty text-muted-foreground"
              >
                {paragraph}
              </p>
            ))}
          </div>
        ))}
      </div>
      <div className="mt-10 flex items-center justify-between gap-6 text-[0.6875rem] tracking-[0.2em] text-muted-foreground uppercase">
        <p>{notice.updated}</p>
        <button type="button" onClick={onClose} className={quiet}>
          <Roll>{notice.close}</Roll>
        </button>
      </div>
    </section>
  )
}
