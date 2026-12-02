/** src/theme/tokens.ts as CSS: Tailwind's @theme, the custom properties in :root, and the dark theme's overrides */
import {
  layer,
  line,
  primitives,
  root,
  scope,
  semantic,
  theme,
} from "../src/theme/tokens.ts"

export const TOKENS_CSS = new URL("../src/theme/tokens.css", import.meta.url)

type Entry = readonly [name: string, value: string | number]

const block = (selector: string, entries: readonly Entry[]) =>
  `${selector} {\n${entries.map(([name, value]) => `  --${name}: ${value};`).join("\n")}\n}\n`

/** The stylesheet, unformatted: Prettier lays it out before it is written or compared */
export function tokensCss(): string {
  const themed = Object.entries(theme).flatMap(([group, values]) =>
    Object.entries(values).map(([name, value]): Entry => [
      `${group}-${name}`,
      value,
    ])
  )
  return [
    "/* Generated from src/theme/tokens.ts by `pnpm tokens`: edit that file, not this one */",
    block("@theme inline", themed),
    block(":root", [
      ...primitives(),
      ...Object.entries(root),
      ...Object.entries(line),
      ...Object.entries(layer).map(([name, z]): Entry => [`z-${name}`, z]),
      ...Object.entries(semantic.shared),
      ...Object.entries(semantic.light),
    ]),
    block(".dark", Object.entries(semantic.dark)),
    ...Object.entries(scope).map(([selector, roles]) =>
      block(selector, Object.entries(roles))
    ),
  ].join("\n")
}
