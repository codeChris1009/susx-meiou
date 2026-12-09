/** The page's language and its messages, for every component under the root layout */
import {
  createContext,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react"

import type source from "./messages/en-US.json"
import { labelLang, type Locale } from "./locales"
import { applyOverrides, NO_OVERRIDES, overrides, subscribe } from "./overrides"

export type MessageKey = keyof typeof source
export type Messages = Readonly<Record<MessageKey, string>>

interface I18n {
  locale: Locale
  /** The page's published messages */
  messages: Messages
  /** This page in another language: the home page's address, or a case's under that language */
  pathIn: (tag: Locale) => string
  /** Whether this is the home page, which holds the sections the header and footer link to */
  home: boolean
}

interface Context extends I18n {
  /** The messages as the page shows them: the published ones, with the admin mode's overrides (./overrides) */
  shown: Messages
}

const I18nContext = createContext<Context | null>(null)

export function I18nProvider({
  locale,
  messages,
  pathIn,
  home,
  children,
}: I18n & { children: ReactNode }) {
  const replaced = useSyncExternalStore(
    subscribe,
    overrides,
    () => NO_OVERRIDES
  )[locale]
  const shown = useMemo(
    () => applyOverrides(messages, replaced),
    [messages, replaced]
  )
  return (
    <I18nContext.Provider
      value={useMemo(
        () => ({ locale, messages, shown, pathIn, home }),
        [locale, messages, shown, pathIn, home]
      )}
    >
      {children}
    </I18nContext.Provider>
  )
}

/** The page's messages, published and as shown, for the admin mode's editor */
export function useMessages() {
  const i18n = useContext(I18nContext)
  if (!i18n) throw new Error("useMessages outside <I18nProvider>")
  return { published: i18n.messages, shown: i18n.shown }
}

type Vars = Readonly<Record<string, string | number>>

/** `{name}` in a message, filled from `vars`; an unknown name stays as written, so a slip shows on the page */
const fill = (text: string, vars?: Vars) =>
  vars
    ? text.replace(/\{(\w+)\}/g, (all, name: string) =>
        String(vars[name] ?? all)
      )
    : text

/**
 * The page's language and how to read its messages as shown. The functions keep their identity while the language and
 * the shown text do: for a visitor, for as long as the page is open
 */
export function useI18n() {
  const i18n = useContext(I18nContext)
  if (!i18n) throw new Error("useI18n outside <I18nProvider>")
  return useMemo(() => {
    const { locale, shown: messages, pathIn, home } = i18n
    return {
      locale,
      pathIn,
      home,
      /** The language of the uppercase labels: see labelLang in ./locales */
      labels: labelLang(locale),
      t: (key: MessageKey, vars?: Vars) => fill(messages[key], vars),
      /** A message that may not exist, such as the text of a project the weekly sync has only just found */
      maybe: (key: string): string | undefined =>
        key in messages ? messages[key as MessageKey] : undefined,
    }
  }, [i18n])
}
