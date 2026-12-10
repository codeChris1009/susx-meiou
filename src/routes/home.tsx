import { App } from "@/App"
import { messagesFor } from "@/i18n/messages"
import { LIVE, SOURCE, isLiveLocale, pathOf } from "@/i18n/locales"
import { site } from "@/site"
import { socialImage } from "@/lib/social"

import type { Route } from "./+types/home"

/**
 * Runs at build, once per prerendered language: the page's HTML carries that language's messages and no other. The
 * source language has no tag in its address, so `/en-US` is not a page.
 */
export function loader({ params }: Route.LoaderArgs) {
  const locale = params.lang ?? SOURCE
  if (params.lang === SOURCE || !isLiveLocale(locale))
    throw new Response("Not Found", { status: 404 })
  return { locale, messages: messagesFor(locale) }
}

const ogLocale = (tag: string) => tag.replace("-", "_")

export const meta: Route.MetaFunction = ({ loaderData }) => {
  if (!loaderData) return []
  const { locale, messages } = loaderData
  const url = `${site.url}${pathOf(locale)}`
  return [
    { title: messages["meta.title"] },
    { name: "description", content: messages["meta.description"] },
    { tagName: "link", rel: "canonical", href: url },
    ...LIVE.map((l) => ({
      tagName: "link",
      rel: "alternate",
      hrefLang: l.tag,
      href: `${site.url}${pathOf(l.tag)}`,
    })),
    {
      tagName: "link",
      rel: "alternate",
      hrefLang: "x-default",
      href: `${site.url}${pathOf(SOURCE)}`,
    },
    { property: "og:type", content: "website" },
    { property: "og:url", content: url },
    { property: "og:locale", content: ogLocale(locale) },
    { property: "og:title", content: messages["meta.title"] },
    { property: "og:description", content: messages["meta.description"] },
    ...socialImage(),
  ]
}

export default function Home() {
  return <App />
}
