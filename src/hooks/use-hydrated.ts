import { useSyncExternalStore } from "react"

const never = () => () => undefined

/**
 * False while React hydrates the prerendered HTML, true from then on. A part that depends on the address's query
 * (`?p=3`), which the prerendered HTML never had, waits for it, so hydration matches the HTML it was given
 */
export const useHydrated = () =>
  useSyncExternalStore(
    never,
    () => true,
    () => false
  )
