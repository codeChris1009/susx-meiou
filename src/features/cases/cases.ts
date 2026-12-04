/**
 * Every case study, in the order they are listed. Each is written from its repository: the code, its history and its
 * docs; a case states only what those show, and leaves out a chapter that has nothing true to say (progress: phase 4).
 */
import type { CaseStudy } from "./case.ts"

/** The case about this site, which the footer links to */
export const SITE_CASE = "susx-meiou"

export const CASES: readonly CaseStudy[] = [
  {
    slug: SITE_CASE,
    title: "susx.meiou",
    repos: [],
    url: "https://susx-meiou.susx.workers.dev",
    sourceUrl: "https://github.com/codeChris1009/susx-meiou",
    stack: [
      "React Router 8",
      "TypeScript",
      "Tailwind CSS",
      "FastAPI",
      "Python Workers",
      "Cloudflare D1",
      "Cloudflare KV",
      "Turnstile",
      "GitHub Actions",
    ],
    chapters: [
      "overview",
      "problem",
      "constraints",
      "architecture",
      "decisions",
      "hard-parts",
      "results",
      "next",
    ],
    decisions: 6,
    architecture: [
      {
        id: "page",
        nodes: ["React Router 8", "Prerender", "Workers static assets"],
      },
      { id: "visit", nodes: ["sendBeacon", "meiou-api", "FastAPI", "D1"] },
      { id: "message", nodes: ["Turnstile", "meiou-api", "Siteverify", "D1"] },
      {
        id: "change",
        nodes: [
          "GitHub Actions",
          "meiou-api-staging",
          "Performance gate",
          "meiou-api",
        ],
      },
      { id: "daily", nodes: ["Cron Trigger", "monthly_totals", "D1"] },
    ],
  },
]

/** The case a repository's card opens, if it has one */
export const caseOf = (repo: string) =>
  CASES.find((study) => study.repos.includes(repo))

export const caseBySlug = (slug: string) =>
  CASES.find((study) => study.slug === slug)
