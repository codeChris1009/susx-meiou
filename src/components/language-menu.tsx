import { ChevronDown, Languages } from "lucide-react"
import type { MouseEvent } from "react"

import { Roll, actionVariants } from "@/components/action"
import { useI18n } from "@/i18n/i18n"
import { LIVE, type Locale, pathOf, primaryLanguage } from "@/i18n/locales"

/** The panel's id, which the button names as its popover target */
const MENU = "language-menu"

/** The same section on another language's page, or that page's top when the reader is above every section */
export const pageIn = (tag: Locale, section?: string | null) =>
  section ? `${pathOf(tag)}#${section}` : pathOf(tag)

/**
 * Closes the panel as a choice is made: the current language stays on this page, and a page left for another language
 * comes back from the back/forward cache with its panel shut
 */
const close = (event: MouseEvent<HTMLAnchorElement>) =>
  event.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover()

/**
 * The header's language switch: a button with the page's language code, and a panel of every published language, each
 * named in itself. The panel is a native popover, so the browser opens and closes it (Escape, a click outside, the
 * button again) without script, and it needs no inline style under the CSP. Each choice is a plain link to that
 * language's page, kept at the section the reader is on.
 */
export function LanguageMenu({ section }: { section?: string | null }) {
  const { t, locale, home, pathIn } = useI18n()
  return (
    <div className="language-switch">
      <button
        type="button"
        popoverTarget={MENU}
        className={actionVariants({
          tone: "quiet",
          className: "language-trigger gap-1.5 px-2",
        })}
      >
        <Languages
          aria-hidden
          className="size-4 transition-transform duration-500 ease-(--ease-settle) group-hover/action:scale-110"
        />
        <span className="sr-only">{t("header.language")}</span>
        <Roll>{primaryLanguage(locale).toUpperCase()}</Roll>
        <ChevronDown aria-hidden className="language-chevron size-3" />
      </button>
      <div id={MENU} popover="auto" className="language-menu">
        <ul aria-label={t("header.language")}>
          {LIVE.map((l) => (
            <li key={l.tag}>
              <a
                href={home ? pageIn(l.tag, section) : pathIn(l.tag)}
                hrefLang={l.tag}
                lang={l.tag}
                aria-current={l.tag === locale ? "page" : undefined}
                onClick={close}
                className={actionVariants({
                  tone: "quiet",
                  className: "language-option w-full justify-between gap-6",
                })}
              >
                <Roll>{l.name}</Roll>
                <span
                  aria-hidden
                  className="text-label tracking-20 tabular-nums opacity-60"
                >
                  {l.tag.toUpperCase()}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
