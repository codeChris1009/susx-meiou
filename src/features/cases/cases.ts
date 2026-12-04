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
  {
    slug: "fovea",
    title: "Fovea",
    repos: ["fovea"],
    url: "https://fovea.susx.workers.dev/",
    sourceUrl: null,
    stack: [
      "Astro 7",
      "React 19",
      "TypeScript 7",
      "Tailwind CSS v4",
      "Zod",
      "WebGL",
      "Cloudflare Workers",
      "Cloudflare D1",
      "Python 3.13",
      "Playwright",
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
      { id: "publish", nodes: ["content/*.json", "Zod", "pnpm content", "D1"] },
      { id: "build", nodes: ["D1", "Worker API", "Astro", "Static pages"] },
      {
        id: "read",
        nodes: ["Workers static assets", "Astro", "React islands"],
      },
      {
        id: "turn",
        nodes: ["DOM page", "modern-screenshot", "WebGL", "CSS 3D fallback"],
      },
      {
        id: "ship",
        nodes: ["GitHub Actions", "D1", "Worker", "Smoke test", "Rollback"],
      },
    ],
  },
  {
    slug: "yi-64",
    title: "YI·64",
    repos: ["yi-64"],
    url: "https://codechris1009.github.io/yi-64/",
    sourceUrl: null,
    stack: [
      "Next.js 16",
      "React 19",
      "TypeScript",
      "Three.js",
      "React Three Fiber",
      "GSAP",
      "Tailwind CSS v4",
      "Cloudflare Workers",
      "Workers AI",
      "Vitest",
      "GitHub Actions",
      "GitHub Pages",
    ],
    chapters: [
      "overview",
      "problem",
      "constraints",
      "architecture",
      "decisions",
      "hard-parts",
      "results",
    ],
    decisions: 6,
    architecture: [
      {
        id: "page",
        nodes: ["Next.js static export", "GitHub Pages", "Three.js"],
      },
      { id: "cast", nodes: ["POST /cast", "Web Crypto", "HMAC token"] },
      { id: "read", nodes: ["HMAC token", "POST /divine", "Workers AI"] },
      {
        id: "observe",
        nodes: [
          "POST /observe",
          "Workers AI",
          "King Wen number",
          "Hexagram tables",
        ],
      },
      {
        id: "ship",
        nodes: [
          "GitHub Actions",
          "Vitest",
          "GitHub Pages",
          "Cloudflare Workers",
        ],
      },
    ],
  },
  {
    slug: "pokemon",
    title: "Pokémon anime archives",
    repos: [
      "pokemon-anti-org",
      "pokemon-girl-friends",
      "pokemon-gym-leaders",
      "pokemon-rivals",
      "pokemon-ash",
    ],
    url: "https://pokemon-ash.susx.workers.dev/",
    sourceUrl: null,
    stack: [
      "Next.js 16",
      "React 19",
      "TypeScript",
      "three.js",
      "WebGPU",
      "GSAP",
      "Tailwind CSS v4",
      "FastAPI",
      "Pydantic v2",
      "Hono",
      "Cloudflare Workers",
      "Python Workers",
      "GitHub Actions",
      "GitHub Pages",
    ],
    chapters: [
      "overview",
      "problem",
      "constraints",
      "architecture",
      "decisions",
      "hard-parts",
      "results",
    ],
    decisions: 6,
    architecture: [
      {
        id: "pages",
        nodes: ["Next.js 14", "Static export", "GitHub Pages", "FastAPI"],
      },
      { id: "edge", nodes: ["Next.js 16", "Workers static assets", "Hono"] },
      {
        id: "contracts",
        nodes: [
          "Pydantic v2",
          "Pipeline",
          "TypeScript types",
          "FastAPI on Python Workers",
        ],
      },
      {
        id: "world",
        nodes: ["three.js WebGPURenderer", "TSL", "WebGL2 fallback"],
      },
      {
        id: "ship",
        nodes: [
          "GitHub Actions",
          "Secret scan",
          "Asset limits",
          "Cloudflare Workers",
        ],
      },
    ],
  },
]

/** The case a repository's card opens, if it has one */
export const caseOf = (repo: string) =>
  CASES.find((study) => study.repos.includes(repo))

export const caseBySlug = (slug: string) =>
  CASES.find((study) => study.slug === slug)
