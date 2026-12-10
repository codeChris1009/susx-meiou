import { CasePage } from "@/features/cases/case-page"
import { casePath } from "@/features/cases/case"
import { caseBySlug } from "@/features/cases/cases"
import { reloadOnPathOnly } from "@/features/present/path"
import { messagesFor } from "@/i18n/messages"
import { LIVE, SOURCE, isLiveLocale } from "@/i18n/locales"
import { site } from "@/site"
import { socialImage } from "@/lib/social"

import type { Route } from "./+types/case"

/**
 * A case study (src/features/cases), prerendered once per language and case at build. Like the home page, the source
 * language has no tag in its address. The page carries its own case's words and no other's.
 */
export function loader({ params }: Route.LoaderArgs) {
  const locale = params.lang ?? SOURCE
  const study = caseBySlug(params.slug)
  if (params.lang === SOURCE || !isLiveLocale(locale) || !study)
    throw new Response("Not Found", { status: 404 })
  return { locale, slug: study.slug, messages: messagesFor(locale, study.slug) }
}

export const shouldRevalidate = reloadOnPathOnly

export const meta: Route.MetaFunction = ({ loaderData }) => {
  if (!loaderData) return []
  const { locale, slug, messages } = loaderData
  const study = caseBySlug(slug)!
  const title = messages["study.metaTitle"]
    .replace("{title}", study.title)
    .replace("{name}", site.name)
  const description = messages[`case.${slug}.lede` as keyof typeof messages]
  const url = `${site.url}${casePath(locale, slug)}`
  return [
    { title },
    { name: "description", content: description },
    { tagName: "link", rel: "canonical", href: url },
    ...LIVE.map((l) => ({
      tagName: "link",
      rel: "alternate",
      hrefLang: l.tag,
      href: `${site.url}${casePath(l.tag, slug)}`,
    })),
    {
      tagName: "link",
      rel: "alternate",
      hrefLang: "x-default",
      href: `${site.url}${casePath(SOURCE, slug)}`,
    },
    { property: "og:type", content: "article" },
    { property: "og:url", content: url },
    { property: "og:locale", content: locale.replace("-", "_") },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    ...socialImage(study.repos[0]),
  ]
}

export default function Case({ loaderData }: Route.ComponentProps) {
  return <CasePage slug={loaderData.slug} />
}
