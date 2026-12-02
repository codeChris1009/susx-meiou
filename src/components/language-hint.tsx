import { X } from "lucide-react"
import { useState, useSyncExternalStore } from "react"

import { useI18n } from "@/i18n/i18n"
import {
  LIVE,
  type Locale,
  localeOf,
  pathOf,
  primaryLanguage,
} from "@/i18n/locales"

/** The first published language among the browser's, by exact tag and then by language alone (fr-CA reads fr) */
export function preferredLocale(
  languages: readonly string[]
): Locale | undefined {
  for (const lang of languages) {
    const exact = LIVE.find((l) => l.tag.toLowerCase() === lang.toLowerCase())
    if (exact) return exact.tag
    const near = LIVE.find(
      (l) => primaryLanguage(l.tag) === primaryLanguage(lang)
    )
    if (near) return near.tag
  }
  return undefined
}

/**
 * Offers the page in the browser's language when it is published and differs from this page's; it never redirects
 * (docs/cv-site-design.md §11). Dismissing it lasts until the next page load: nothing is stored, as the privacy notice
 * promises.
 */
const subscribe = (change: () => void) => {
  addEventListener("languagechange", change)
  return () => removeEventListener("languagechange", change)
}

export function LanguageHint() {
  const { t, locale } = useI18n()
  // The browser's languages are unknown while prerendering, so the page renders without the hint and adds it after
  const preferred = useSyncExternalStore(
    subscribe,
    () => preferredLocale(navigator.languages),
    () => undefined
  )
  const [dismissed, setDismissed] = useState(false)
  const offer =
    !dismissed &&
    preferred &&
    primaryLanguage(preferred) !== primaryLanguage(locale)
      ? preferred
      : undefined

  if (!offer) return null
  const { name } = localeOf(offer)
  return (
    <aside className="fixed bottom-4 left-4 z-(--z-plate) flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-lg bg-popover py-2 pr-2 pl-4 text-sm text-popover-foreground shadow-outline">
      <a
        href={pathOf(offer)}
        hrefLang={offer}
        lang={offer}
        className="underline-offset-4 hover:underline"
      >
        {t("language.hint", { language: name })}
      </a>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label={t("language.dismiss")}
        className="pressable grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
      >
        <X aria-hidden className="size-3.5" />
      </button>
    </aside>
  )
}
