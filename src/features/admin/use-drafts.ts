import { useCallback, useEffect, useState } from "react"

import { NO_OVERRIDES, type Overrides, setOverrides } from "@/i18n/overrides"

import { type Draft, drafts as readDrafts, type Failure } from "./api"

/** The text Alan is typing in the editor, unsaved */
export interface Typing {
  readonly key: string
  readonly locale: string
  readonly text: string
}

/** The text Alan's tab shows in place of the published text: every draft, and over them what he is typing */
export function overridesOf(
  drafts: readonly Draft[],
  typing: Typing | null
): Overrides {
  const byLocale = new Map<string, Map<string, string>>()
  const put = ({ key, locale, text }: Typing) => {
    const keys = byLocale.get(locale) ?? new Map<string, string>()
    byLocale.set(locale, keys.set(key, text))
  }
  drafts.forEach(put)
  if (typing) put(typing)
  return Object.fromEntries(
    Array.from(byLocale, ([locale, keys]) => [locale, Object.fromEntries(keys)])
  )
}

/**
 * Whether a draft would stop a publish: the published text changed after it began. One of a message that is gone, or
 * one that reads as published already, is only dropped (planPublish in scripts/publish-plan.ts)
 */
export const stopsPublish = ({ stale, published, text }: Draft) =>
  stale && published !== null && published !== text

/**
 * Alan's drafts, read when the toolbar appears and again on `refresh`, and replaced by the list each save answers
 * with. While the admin mode is on, the page shows every draft, and what he is typing over them
 */
export function useDrafts() {
  const [list, setList] = useState<readonly Draft[]>([])
  const [failure, setFailure] = useState<Failure | null>(null)
  const [typing, setTyping] = useState<Typing | null>(null)

  const replace = useCallback((next: readonly Draft[]) => {
    setList(next)
    setFailure(null)
  }, [])
  const refresh = useCallback(() => {
    void readDrafts().then((result) =>
      result.ok ? replace(result.data) : setFailure(result.failure)
    )
  }, [replace])

  useEffect(refresh, [refresh])
  useEffect(() => setOverrides(overridesOf(list, typing)), [list, typing])
  useEffect(() => () => setOverrides(NO_OVERRIDES), [])

  return { list, failure, typing, setTyping, replace, refresh }
}
