/**
 * Text the admin mode shows in place of the published messages while Alan works on them: his drafts, and the text he
 * is typing (docs/cv-site-design.md §7, 編輯模式). It lives outside React, so the admin chunk can set it and the
 * I18nProvider can read it. A visitor's tab never sets it: their pages read the published text, as prerendered.
 */
import type { Messages } from "./i18n"

/** Per language tag, the text to show for each key */
export type Overrides = Readonly<
  Record<string, Readonly<Record<string, string>> | undefined>
>

/** What the prerender and hydration read, so the first render matches the HTML */
export const NO_OVERRIDES: Overrides = {}

let current = NO_OVERRIDES
const listeners = new Set<() => void>()

export const overrides = () => current

export function setOverrides(next: Overrides) {
  current = next
  for (const listener of listeners) listener()
}

export function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * `messages` with the text `replaced` holds for its keys. A key the page does not carry stays out, such as a case's
 * text on another page; with nothing to replace, `messages` itself comes back
 */
export function applyOverrides(
  messages: Messages,
  replaced: Readonly<Record<string, string>> | undefined
): Messages {
  if (!replaced) return messages
  const shown: Record<string, string> = { ...messages }
  for (const [key, text] of Object.entries(replaced)) {
    if (Object.hasOwn(messages, key)) shown[key] = text
  }
  return shown as Messages
}
