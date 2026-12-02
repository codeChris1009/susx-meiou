/**
 * Stamps every translation in src/i18n/messages against en-US (scripts/i18n-messages.ts). Write or fix a translation as
 * a bare string, run `pnpm i18n`, and it records the source text it came from; scripts/i18n.test.ts then fails on any
 * translation whose source has moved since.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { format, resolveConfig } from "prettier"

import { SOURCE } from "../src/i18n/locales.ts"
import { type Draft, type Source, stamp } from "./i18n-messages.ts"

const dir = new URL("../src/i18n/messages/", import.meta.url)
const read = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(name, dir), "utf8"))
const source = read(`${SOURCE}.json`) as Source

for (const name of readdirSync(dir)) {
  if (!name.endsWith(".json") || name === `${SOURCE}.json`) continue
  const filepath = fileURLToPath(new URL(name, dir))
  const stamped = stamp(source, read(name) as Draft)
  const json = await format(JSON.stringify(stamped), {
    ...(await resolveConfig(filepath)),
    filepath,
  })
  writeFileSync(filepath, json)
  const machine = Object.values(stamped).filter((e) => e.status === "machine")
  console.log(
    `i18n: ${name} ${Object.keys(stamped).length}/${Object.keys(source).length} keys, ${machine.length} machine`
  )
}
