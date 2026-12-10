import { withCaseLedes } from "@/features/cases/ledes"
import { CvPage } from "@/features/cv/cv-page"
import { cvPath } from "@/features/cv/path"
import { SOURCE, isLiveLocale } from "@/i18n/locales"
import { site } from "@/site"
import { socialImage } from "@/lib/social"

import type { Route } from "./+types/cv"

/**
 * The CV as one printable document (src/features/cv/cv-page.tsx), prerendered once per language; it carries the home
 * page's words and each case's lede, for the case studies it lists
 */
export function loader({ params }: Route.LoaderArgs) {
  const locale = params.lang ?? SOURCE
  if (params.lang === SOURCE || !isLiveLocale(locale))
    throw new Response("Not Found", { status: 404 })
  return { locale, messages: withCaseLedes(locale) }
}

export const meta: Route.MetaFunction = ({ loaderData }) => {
  if (!loaderData) return []
  const { locale, messages } = loaderData
  return [
    { title: messages["cv.metaTitle"].replace("{name}", site.name) },
    { name: "description", content: messages["cv.positioning"] },
    ...socialImage(),
    { tagName: "link", rel: "canonical", href: `${site.url}${cvPath(locale)}` },
  ]
}

export default function Cv() {
  return <CvPage />
}
