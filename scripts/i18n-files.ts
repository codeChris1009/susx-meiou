/** The message files on disk, for the scripts that read and write them (`pnpm i18n` and the publish) */
import { readFileSync, writeFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const DIR = new URL("../src/i18n/messages/", import.meta.url)

export const readMessageFile = (tag: string): unknown =>
  JSON.parse(readFileSync(new URL(`${tag}.json`, DIR), "utf8"))

/**
 * Writes a file as Prettier formats it, so `pnpm format:check` passes and a change shows only the lines it changed.
 * Prettier is loaded here, so a script that only reads can run before `pnpm install`
 */
export async function writeMessageFile(
  tag: string,
  messages: object
): Promise<void> {
  const { format, resolveConfig } = await import("prettier")
  const filepath = fileURLToPath(new URL(`${tag}.json`, DIR))
  const json = await format(JSON.stringify(messages), {
    ...(await resolveConfig(filepath)),
    filepath,
  })
  writeFileSync(filepath, json)
}
