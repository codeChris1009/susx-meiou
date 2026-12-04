import { CASES } from "@/features/cases/cases"
import { OverviewDeck } from "@/features/present/overview-deck"
import { presentPath, reloadOnPathOnly } from "@/features/present/path"
import { type MessageKey } from "@/i18n/i18n"
import { messagesFor } from "@/i18n/messages"
import { SOURCE, isLiveLocale } from "@/i18n/locales"
import { site } from "@/site"

import type { Route } from "./+types/present"

/**
 * The overview talk (docs/cv-site-design.md §3), prerendered once per language. It carries the home page's words and
 * each case's one-line lede, for the slide that lists them, and no case's chapters.
 */
export function loader({ params }: Route.LoaderArgs) {
  const locale = params.lang ?? SOURCE
  if (params.lang === SOURCE || !isLiveLocale(locale))
    throw new Response("Not Found", { status: 404 })
  const ledes = Object.fromEntries(
    CASES.map((study) => {
      const key = `case.${study.slug}.lede` as MessageKey
      return [key, messagesFor(locale, study.slug)[key]]
    })
  )
  return { locale, messages: { ...messagesFor(locale), ...ledes } }
}

export const shouldRevalidate = reloadOnPathOnly

export const meta: Route.MetaFunction = ({ loaderData }) => {
  if (!loaderData) return []
  const { locale, messages } = loaderData
  return [
    { title: messages["present.title"].replace("{name}", site.name) },
    { name: "description", content: messages["cv.positioning"] },
    // A talk to give, not a page to find: the home page carries the same words for search
    { name: "robots", content: "noindex" },
    {
      tagName: "link",
      rel: "canonical",
      href: `${site.url}${presentPath(locale)}`,
    },
  ]
}

export default function Present() {
  return <OverviewDeck />
}
