/**
 * Stamps every translation in src/i18n/messages against en-US (scripts/i18n-messages.ts). Write or fix a translation as
 * a bare string, run `pnpm i18n`, and it records the source text it came from; scripts/i18n.test.ts then fails on any
 * translation whose source has moved since.
 */
import { readdirSync } from "node:fs"

import { SOURCE } from "../src/i18n/locales.ts"
import { readMessageFile, writeMessageFile } from "./i18n-files.ts"
import { type Draft, type Source, stamp } from "./i18n-messages.ts"

const source = readMessageFile(SOURCE) as Source
const names = readdirSync(new URL("../src/i18n/messages/", import.meta.url))

for (const name of names) {
  const tag = name.replace(/\.json$/, "")
  if (tag === name || tag === SOURCE) continue
  const stamped = stamp(source, readMessageFile(tag) as Draft)
  await writeMessageFile(tag, stamped)
  const machine = Object.values(stamped).filter((e) => e.status === "machine")
  console.log(
    `i18n: ${name} ${Object.keys(stamped).length}/${Object.keys(source).length} keys, ${machine.length} machine`
  )
}
