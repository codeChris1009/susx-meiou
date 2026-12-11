import type { Curation } from "./types.ts"

export const curation = {
  practice: [
    "React-TodoList0",
    "demoIndieBookstore",
    "Py-Bookshelf0",
    "demo-3js-Gallery0",
  ],
  order: [
    "fovea",
    "yi-64",
    "pokemon-ash",
    "pokemon-rivals",
    "pokemon-gym-leaders",
    "pokemon-girl-friends",
    "pokemon-anti-org",
  ],
  // A project's text is project.<repo> in src/i18n/messages, in every language: what it is, and in
  // project.<repo>.tech how it is built, which goes with its stack here
  overrides: {
    fovea: {
      title: "Fovea",
      stack: ["Astro", "React", "WebGL", "Cloudflare D1"],
    },
    "yi-64": {
      title: "YI 64",
      stack: ["Next.js", "three.js", "Cloudflare Workers", "Workers AI"],
    },
    "pokemon-ash": {
      title: "I Choose You",
      stack: ["Next.js", "three.js", "FastAPI", "Pydantic"],
    },
    "pokemon-rivals": {
      title: "Pokémon Rivals",
      stack: ["Next.js", "WebGPU", "Pydantic", "FastAPI"],
    },
    "pokemon-gym-leaders": {
      title: "Gym Leaders",
      stack: ["Next.js", "WebGPU", "Hono", "Cloudflare Workers"],
    },
    "pokemon-girl-friends": {
      title: "Pokémon Heroines",
      stack: ["Next.js", "React Three Fiber", "WebGPU", "FastAPI"],
    },
    "pokemon-anti-org": {
      title: "Pokémon Anti Org",
      stack: ["Next.js", "React Three Fiber", "WebGPU", "FastAPI"],
    },
    Pardonomics: {
      stack: ["Next.js", "D3", "FastAPI", "Python Workers"],
    },
    "React-TodoList0": {
      title: "React Todo List",
      stack: ["React", "Vite", "GitHub Pages"],
    },
    demoIndieBookstore: {
      title: "Indie Bookstore",
      stack: ["HTML", "CSS", "JavaScript"],
    },
    "Py-Bookshelf0": {
      title: "Neon Bookshelf",
      stack: ["React", "Vite", "FastAPI", "Render"],
    },
    "demo-3js-Gallery0": {
      title: "3D Art Gallery",
      stack: ["three.js", "Vite", "tween.js"],
    },
  },
} as const satisfies Curation
