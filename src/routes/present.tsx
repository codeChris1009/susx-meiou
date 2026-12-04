import { withCaseLedes } from "@/features/cases/ledes"
import { OverviewDeck } from "@/features/present/overview-deck"
import { presentPath, reloadOnPathOnly } from "@/features/present/path"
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
  return { locale, messages: withCaseLedes(locale) }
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
