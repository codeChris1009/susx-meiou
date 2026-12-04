/** Plain data and relative imports only: react-router.config.ts reads it to list the pages to prerender */
import type { ShouldRevalidateFunctionArgs } from "react-router"

import { type Locale, pathOf } from "../../i18n/locales.ts"

/** Where the overview talk lives in a language: `/present/`, `/zh-TW/present/` */
export const presentPath = (tag: Locale) => `${pathOf(tag)}present/`

/** A deck's `?p=N` changes only the query, never the page's words: moving between slides loads nothing */
export const reloadOnPathOnly = ({
  currentUrl,
  nextUrl,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) =>
  currentUrl.pathname !== nextUrl.pathname && defaultShouldRevalidate
