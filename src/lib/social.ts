/** The picture a shared link shows (Notion, LinkedIn, Slack and the like read it from the page's meta tags) */
import type { MetaDescriptor } from "react-router"

import taken from "@/data/shots.json"
import { site } from "@/site"
import { SHOT, shotPath } from "./assets"

/** `repo` is a work with a picture of its own; without one, the link shows this site */
export function socialImage(repo?: string): MetaDescriptor[] {
  const name = repo && Object.hasOwn(taken, repo) ? repo : site.repo
  return [
    { property: "og:image", content: `${site.url}${shotPath(name)}` },
    { property: "og:image:width", content: String(SHOT.width) },
    { property: "og:image:height", content: String(SHOT.height) },
    { name: "twitter:card", content: "summary_large_image" },
  ]
}
