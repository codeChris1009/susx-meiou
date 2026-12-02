/**
 * The design tokens, one source for CSS and code (docs/cv-site-design.md §13). Ink on paper, with one material: a
 * three-stop metal (champagne in dark, its shadowed face in light) for marks, numerals, hairlines and the scroll rule.
 * Colour proper is left to the screenshots of the work.
 *
 * Three tiers, named as DTCG 2025.10 group paths joined by "-":
 * - primitive: raw values, named for what they are (meiou-100, metal-dark-hi)
 * - semantic: roles, named for what they do (background, metal-hi), one value per theme
 * - component: one component's own values (the gallery's room, the frame round a piece)
 *
 * Feature code reads the semantic and component tiers only; Stylelint holds the CSS to that. `pnpm tokens` writes
 * src/theme/tokens.css from this file (Tailwind's @theme and the custom properties), and tokens.test.ts fails when the
 * two drift. Import from here only where CSS variables cannot reach: three.js, canvas, the browser's theme colour.
 */

/**
 * Neutral: a warm ladder from ivory paper to ink, all on hue 86° in oklch (the hue of the metal) at a chroma low enough
 * to read as white and black, high enough that paper, ink and metal look like one family instead of grey sitting next
 * to gold. No step is pure white or pure black: paper is 0.985 lightness at most, ink 0.178 at least.
 */
const meiou = {
  50: "#fbfaf7",
  100: "#f6f4ef",
  200: "#ebe8e2",
  300: "#e0ddd6",
  400: "#a8a49c",
  500: "#737068",
  600: "#55524c",
  700: "#35332e",
  800: "#23211d",
  900: "#1c1a17",
  950: "#12110f",
  /** One step past ink, for shadows cast on the dark page */
  1000: "#070605",
} as const

/**
 * Metal: the brand mark's three-step gradient plus its brightest face (photon). Dark mode shows the lit face,
 * champagne to warm grey; light mode the shadowed face of the same metal, because the lit face vanishes on paper.
 */
const metal = {
  light: { hi: "#8c8578", mid: "#5e584c", lo: "#332e24", photon: "#3a3630" },
  dark: { hi: "#f5f0de", mid: "#d2ccba", lo: "#7b776f", photon: "#f2efe6" },
} as const

export const primitive = {
  meiou,
  metal,
  /** The one hue on the page, the "online" dot: darker on paper, lighter on ink */
  green: { light: "oklch(0.52 0.13 150)", dark: "oklch(0.72 0.15 150)" },
  red: { light: "oklch(0.577 0.2 27)", dark: "oklch(0.704 0.17 22)" },
  /** The 3D gallery's light: white, with a cool halo */
  ice: { 100: "#c8dcff", 200: "#b4c8ff" },
  white: "#ffffff",
  black: "#000000",
} as const

/** Every name a dotted path flattens to: `metal.dark.hi` is `metal-dark-hi` */
type Names<T, Prefix extends string = ""> = {
  [K in keyof T & (string | number)]: T[K] extends string
    ? `${Prefix}${K}`
    : Names<T[K], `${Prefix}${K}-`>
}[keyof T & (string | number)]

export type PrimitiveName = Names<typeof primitive>

const v = <Name extends string>(name: Name) => `var(--${name})` as const
const p = (name: PrimitiveName) => v(name)
/** `colour` at `share` percent, the rest transparent */
const fade = (colour: string, share: number) =>
  `color-mix(in oklch, ${colour} ${share}%, transparent)`

const light = {
  background: p("meiou-100"),
  foreground: p("meiou-900"),
  card: p("meiou-50"),
  "card-foreground": p("meiou-900"),
  popover: p("meiou-50"),
  "popover-foreground": p("meiou-900"),
  primary: p("meiou-800"),
  "primary-foreground": p("meiou-100"),
  secondary: p("meiou-200"),
  "secondary-foreground": p("meiou-800"),
  muted: p("meiou-200"),
  /** Step 500 is 4.49:1 on paper; a touch of 600 carries it past the 4.5:1 AA floor */
  "muted-foreground": `color-mix(in oklch, ${p("meiou-500")}, ${p("meiou-600")} 22%)`,
  accent: p("meiou-200"),
  "accent-foreground": p("meiou-800"),
  destructive: p("red-light"),
  border: p("meiou-300"),
  input: p("meiou-300"),
  ring: p("meiou-400"),
  "chart-1": p("meiou-300"),
  "chart-2": p("meiou-400"),
  "chart-3": p("meiou-500"),
  "chart-4": p("meiou-600"),
  "chart-5": p("meiou-700"),
  sidebar: p("meiou-50"),
  "sidebar-foreground": p("meiou-900"),
  "sidebar-primary": p("meiou-800"),
  "sidebar-primary-foreground": p("meiou-100"),
  "sidebar-accent": p("meiou-200"),
  "sidebar-accent-foreground": p("meiou-800"),
  "sidebar-border": p("meiou-300"),
  "sidebar-ring": p("meiou-400"),
  /** Shadows are ink, not black: a warm shade of the page's own darkest step */
  shade: p("meiou-950"),
  live: p("green-light"),
  /** The shadowed face of the metal, as on the brand mark */
  "metal-hi": p("metal-light-hi"),
  "metal-mid": p("metal-light-mid"),
  "metal-lo": p("metal-light-lo"),
  "metal-photon": p("metal-light-photon"),
} as const

const dark: Record<keyof typeof light, string> = {
  background: p("meiou-950"),
  foreground: p("meiou-100"),
  card: p("meiou-900"),
  "card-foreground": p("meiou-100"),
  popover: p("meiou-900"),
  "popover-foreground": p("meiou-100"),
  primary: p("meiou-200"),
  "primary-foreground": p("meiou-900"),
  secondary: p("meiou-800"),
  "secondary-foreground": p("meiou-100"),
  muted: p("meiou-800"),
  "muted-foreground": p("meiou-400"),
  accent: p("meiou-800"),
  "accent-foreground": p("meiou-100"),
  destructive: p("red-dark"),
  border: fade(p("meiou-100"), 10),
  input: fade(p("meiou-100"), 15),
  ring: p("meiou-500"),
  "chart-1": p("meiou-300"),
  "chart-2": p("meiou-400"),
  "chart-3": p("meiou-500"),
  "chart-4": p("meiou-600"),
  "chart-5": p("meiou-700"),
  sidebar: p("meiou-900"),
  "sidebar-foreground": p("meiou-100"),
  "sidebar-primary": p("meiou-200"),
  "sidebar-primary-foreground": p("meiou-900"),
  "sidebar-accent": p("meiou-800"),
  "sidebar-accent-foreground": p("meiou-100"),
  "sidebar-border": fade(p("meiou-100"), 10),
  "sidebar-ring": p("meiou-500"),
  shade: p("meiou-1000"),
  live: p("green-dark"),
  /** Champagne to warm grey: the lit face */
  "metal-hi": p("metal-dark-hi"),
  "metal-mid": p("metal-dark-mid"),
  "metal-lo": p("metal-dark-lo"),
  "metal-photon": p("metal-dark-photon"),
}

/** Roles that read the same in both themes */
const shared = {
  /** The lit face of the metal, for the light that falls on paper too */
  "metal-lit": p("metal-dark-mid"),
  /** The light page's paper, for the edges of a dark band that fade into it */
  paper: light.background,
  /** Behind a dialog: the page dimmed to ink, in either theme */
  backdrop: fade(p("meiou-950"), 72),
  /** The 3D gallery's light, on its cursor and the loader's ring: white, with a cool halo */
  glow: p("white"),
  "glow-cool": p("ice-200"),
  "glow-halo": p("ice-100"),
  /** Behind type set over a picture */
  scrim: p("black"),
  /** What a mask keeps: only the alpha counts */
  opaque: p("black"),
} as const

export const semantic = { light, dark, shared } as const

const pick = <Name extends keyof typeof dark>(names: readonly Name[]) =>
  Object.fromEntries(names.map((name) => [name, dark[name]]))

/**
 * Places that take the other theme's roles. The header over the gallery vitrine: on paper it borrows the ink roles
 * while the dark band is beneath it, so it does not sit as a pale strip on the vitrine. The gallery section sets
 * data-header-dark on <html>.
 */
export const scope = {
  "html[data-header-dark]:not(.dark) .site-header": pick([
    "background",
    "foreground",
    "muted-foreground",
    "accent",
    "border",
    "metal-hi",
    "metal-mid",
    "metal-lo",
    "metal-photon",
  ]),
} as const

/**
 * Stacking layers, low to high. The page's layers share one order across files; the low steps lift a part above its
 * siblings inside one component.
 */
export const layer = {
  below: -1,
  raised: 2,
  tip: 5,
  sticky: 20,
  toolbar: 30,
  plate: 40,
  header: 50,
  grain: 60,
  intro: 100,
} as const

/** Line widths, kept in px so a hairline stays one crisp device line at any text size */
export const line = {
  hairline: "1px",
  "outline-width": "1.5px",
} as const

/** Tailwind's theme: each group becomes `--{group}-{name}` in @theme, and a utility such as `text-label` */
export const theme = {
  /*
   * Fallback runs glyph by glyph, so the order is the division of labour: Geist for Latin and digits, Noto Sans TC
   * (self-hosted, unicode-range sliced, so a visitor downloads only the slices this page uses) for every Han glyph,
   * the same on every platform. `lang="zh-Hant-TW"` on <html> keeps shared Han code points on Traditional glyphs.
   */
  font: {
    sans: '"Geist Variable", "Noto Sans TC Variable", ui-sans-serif, system-ui, "PingFang TC", "Microsoft JhengHei", sans-serif, "Apple Color Emoji", "Segoe UI Emoji"',
    heading: "var(--font-sans)",
  },
  color: {
    ...(Object.fromEntries(
      Object.keys(light)
        .filter((name) => !name.startsWith("metal-"))
        .map((name) => [name, v(name)])
    ) as Record<Exclude<keyof typeof light, `metal-${string}`>, string>),
    metal: v("metal-mid"),
    "metal-hi": v("metal-hi"),
    "metal-lo": v("metal-lo"),
  },
  ease: {
    "out-expo": "cubic-bezier(0.16, 1, 0.3, 1)",
    /** A quick start and a long, soft settle: no overshoot, so nothing bounces */
    settle: "cubic-bezier(0.22, 1, 0.36, 1)",
    /** Slow at both ends: the loader's iris opening on the page */
    "in-out-cubic": "cubic-bezier(0.65, 0, 0.35, 1)",
  },
  /** Square corners, softened: one radius, scaled */
  radius: {
    sm: "calc(var(--radius) * 0.6)",
    md: "calc(var(--radius) * 0.8)",
    lg: "var(--radius)",
    xl: "calc(var(--radius) * 1.4)",
    "2xl": "calc(var(--radius) * 1.8)",
    "3xl": "calc(var(--radius) * 2.2)",
    "4xl": "calc(var(--radius) * 2.6)",
    /** The metal frame round a piece, and the picture inside it */
    frame: "3px",
    "frame-inner": "1px",
  },
  text: {
    /** Uppercase labels: section titles, counts, captions */
    label: "0.6875rem",
    /** Actions and the numerals above a heading */
    eyebrow: "0.7rem",
    /** A card's summary, and the hero's line under the greeting */
    lede: "0.95rem",
  },
  /** Letter spacing, named by hundredths of an em: the wide steps are for uppercase labels */
  tracking: {
    4: "0.04em",
    14: "0.14em",
    18: "0.18em",
    20: "0.2em",
    22: "0.22em",
    24: "0.24em",
    26: "0.26em",
    30: "0.3em",
  },
  shadow: {
    /** The frame round a piece, lifted off the page */
    frame: `0 40px 80px -30px ${fade(v("shade"), 80)}`,
    /** An outlined action, and its outline in the metal on hover */
    outline: `inset 0 0 0 1px ${fade(v("foreground"), 16)}`,
    "outline-metal": `inset 0 0 0 1px ${fade(v("metal-mid"), 60)}`,
  },
  spacing: {
    frame: "3px",
  },
} as const

/** Custom properties outside Tailwind's theme */
export const root = {
  radius: "0.35rem",
} as const

/**
 * Components drawn outside CSS. The 3D gallery's room is always ink, whatever the page's theme: a stone floor, warm
 * light and a frame between the metal's mid and low steps.
 */
export const component = {
  room: {
    ink: meiou[950],
    stone: meiou[900],
    photon: metal.dark.photon,
    tint: metal.dark.hi,
    frame: { from: metal.dark.mid, to: metal.dark.lo, at: 0.55 },
  },
  /**
   * The loader's sparks, after the 3D gallery's intro fireworks (demo-3js-Gallery0, INTRO_FIREWORK_COLORS): warm white
   * to champagne gold, light on ink. Light sparks vanish on ivory, so paper gets the same gold a few steps deeper, as
   * gilt.
   */
  ember: {
    dark: ["#ffffffe6", "#fffae6", "#fff5c8", "#ecdc9d", "#ffd48a"],
    light: ["#b08a3e", "#9c7834", "#c29a4c", "#87652a", "#a8843f"],
    /** The cool halo the gallery gave the sparks thrown off its frame */
    halo: primitive.ice[100],
  },
} as const

/** Every primitive by its flattened name */
export function primitives(): Map<PrimitiveName, string> {
  const out = new Map<PrimitiveName, string>()
  const walk = (node: object, prefix: string) => {
    for (const [key, value] of Object.entries(node)) {
      if (typeof value === "string")
        out.set(`${prefix}${key}` as PrimitiveName, value)
      else walk(value as object, `${prefix}${key}-`)
    }
  }
  walk(primitive, "")
  return out
}

/** A semantic value as the colour it names, for code that cannot read CSS: only plain references resolve */
export function resolve(value: string): string {
  const name = /^var\(--([a-z0-9-]+)\)$/.exec(value)?.[1]
  const found = name && primitives().get(name as PrimitiveName)
  if (!found) throw new Error(`${value} is not a reference to a primitive`)
  return found
}
