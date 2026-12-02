import { App } from "@/App"
import { site } from "@/site"

import type { Route } from "./+types/home"

export const meta: Route.MetaFunction = () => [
  { title: site.title },
  { name: "description", content: site.description },
  { property: "og:type", content: "website" },
  { property: "og:url", content: `${site.url}/` },
  { property: "og:title", content: site.title },
  { property: "og:description", content: site.description },
]

export default function Home() {
  return <App />
}
