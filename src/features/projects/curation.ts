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
  overrides: {
    fovea: { title: "Fovea" },
    "yi-64": { title: "YI 64" },
    "pokemon-ash": { title: "I Choose You" },
    "pokemon-rivals": { title: "Pokémon Rivals" },
    "pokemon-gym-leaders": { title: "Gym Leaders" },
    "pokemon-girl-friends": { title: "Pokémon Heroines" },
    "pokemon-anti-org": { title: "Pokémon Anti Org" },
    // The practice sites have no meta description and their repo descriptions are notes to self: each project's text
    // is project.<repo> in src/i18n/messages, in every language
    "React-TodoList0": {
      title: "React Todo List",
    },
    demoIndieBookstore: {
      title: "Indie Bookstore",
    },
    "Py-Bookshelf0": {
      title: "Neon Bookshelf",
    },
    "demo-3js-Gallery0": {
      title: "3D Art Gallery",
    },
  },
} as const satisfies Curation
