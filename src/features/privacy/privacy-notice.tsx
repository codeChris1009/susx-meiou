import { useEffect, useState, useSyncExternalStore } from "react"

import { Roll, actionVariants } from "@/components/action"
import { SECTION, href } from "@/sections"

import { useI18n } from "@/i18n/i18n"

import { ConsentChoice } from "./consent-choice"
import {
  MESSAGE_RETENTION_DAYS,
  RETENTION_DAYS,
  UPDATED,
  notice,
} from "./notice"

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
  const { t, labels } = useI18n()
  return (
    <>
      <p className="prose-cjk max-w-xs text-sm text-pretty text-muted-foreground">
        {t(notice.summary)}
      </p>
      <button
        type="button"
        aria-expanded={shown}
        aria-controls={SECTION.privacy}
        onClick={onToggle}
        lang={labels}
        className={quiet}
      >
        <Roll>{t(shown ? notice.close : notice.open)}</Roll>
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
  const { t, labels, locale } = useI18n()
  // The date sits among the labels, so it takes their language
  const updated = new Intl.DateTimeFormat(labels ?? locale, {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(UPDATED))
  return (
    <section
      id={SECTION.privacy}
      hidden={!shown}
      aria-labelledby={`${SECTION.privacy}-title`}
      className="mt-16 border-t pt-12"
    >
      <h2
        id={`${SECTION.privacy}-title`}
        lang={labels}
        className="text-label tracking-26 text-muted-foreground uppercase"
      >
        {t(notice.title)}
      </h2>
      <div className="mt-8 grid gap-x-12 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {notice.sections.map((section) => (
          <div key={section.heading}>
            <h3 className="text-sm font-medium">{t(section.heading)}</h3>
            {section.paragraphs.map((paragraph) => (
              <p
                key={paragraph}
                className="mt-3 max-w-prose text-sm text-pretty text-muted-foreground"
              >
                {t(paragraph, {
                  days: RETENTION_DAYS,
                  messageDays: MESSAGE_RETENTION_DAYS,
                })}
              </p>
            ))}
          </div>
        ))}
      </div>
      <ConsentChoice />
      <div
        lang={labels}
        className="mt-10 flex items-center justify-between gap-6 text-label tracking-20 text-muted-foreground uppercase"
      >
        <p>{t(notice.updated, { date: updated })}</p>
        <button type="button" onClick={onClose} className={quiet}>
          <Roll>{t(notice.close)}</Roll>
        </button>
      </div>
    </section>
  )
}
