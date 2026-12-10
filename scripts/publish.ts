/**
 * The publish workflow's steps (.github/workflows/publish.yml), one subcommand each; what they decide is in
 * scripts/publish-plan.ts. Work files go to $RUNNER_TEMP/publish. Only languages and keys are printed: the repository
 * is public, and so are its Actions logs
 *
 *   node scripts/publish.ts plan             # D1's drafts into the message files, and the prompt to translate
 *   node scripts/publish.ts translate FILE   # Claude's translations, from the action's execution file
 *   node scripts/publish.ts settle           # delete the drafts the commit published
 *   node scripts/publish.ts notify           # tell Discord how the run ended
 *
 * `settle` and `notify` run before `pnpm install`, so nothing here imports a package at the top
 */
import { randomUUID } from "node:crypto"
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { SOURCE } from "../src/i18n/locales.ts"
import { readMessageFile, writeMessageFile } from "./i18n-files.ts"
import {
  TARGETS,
  type DraftRow,
  type Messages,
  type Settlement,
  type TranslationRequest,
  answerFrom,
  commitMessage,
  notice,
  outcomeOf,
  planPublish,
  reportLines,
  settlement,
  translationPrompt,
  withTranslations,
} from "./publish-plan.ts"

const WORK = join(process.env.RUNNER_TEMP ?? tmpdir(), "publish")
const workFile = (name: string) => join(WORK, name)

/** meiou's database, by the name admin/wrangler.jsonc binds */
const DATABASE = "meiou"

function env(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is not set (README → Setup)`)
  return value
}

/** One output of the workflow step, in the form that takes several lines */
function output(name: string, value: string) {
  const file = process.env.GITHUB_OUTPUT
  if (!file) return
  const end = `END_${randomUUID()}`
  appendFileSync(file, `${name}<<${end}\n${value}\n${end}\n`)
}

interface Answer<T> {
  success: boolean
  result: T
  errors?: { message: string }[]
}

async function cloudflare<T>(url: string, init: RequestInit): Promise<T> {
  const response = await fetch(url, init)
  const body = (await response.json()) as Answer<T>
  if (!response.ok || !body.success) {
    const errors = body.errors?.map((e) => e.message).join("; ")
    throw new Error(`Cloudflare answered ${response.status}: ${errors}`)
  }
  return body.result
}

/** Runs statements, with their parameters, on D1 over Cloudflare's HTTP API; the database is found by its name */
async function database() {
  const base = `https://api.cloudflare.com/client/v4/accounts/${env("CLOUDFLARE_ACCOUNT_ID")}/d1/database`
  const headers = {
    Authorization: `Bearer ${env("CLOUDFLARE_API_TOKEN")}`,
    "Content-Type": "application/json",
  }
  const found = await cloudflare<{ name: string; uuid: string }[]>(
    `${base}?name=${DATABASE}`,
    { headers }
  )
  const uuid = found.find((d) => d.name === DATABASE)?.uuid
  if (!uuid) throw new Error(`No D1 database is called ${DATABASE}`)
  return async <Row>(sql: string, ...params: string[]): Promise<Row[]> => {
    const [first] = await cloudflare<{ results: Row[] }[]>(
      `${base}/${uuid}/query`,
      { method: "POST", headers, body: JSON.stringify({ sql, params }) }
    )
    return first.results
  }
}

const readMessages = (): Messages => ({
  source: readMessageFile(SOURCE) as Messages["source"],
  translations: Object.fromEntries(
    TARGETS.map((tag) => [tag, readMessageFile(tag)])
  ) as Messages["translations"],
})

/** Every file of `messages`, by language */
const filesOf = (messages: Messages): [string, object][] => [
  [SOURCE, messages.source],
  ...TARGETS.map((tag): [string, object] => [tag, messages.translations[tag]]),
]

/** Writes the files in which `next` differs from `previous` */
async function writeChanged(previous: Messages, next: Messages) {
  const before = new Map(filesOf(previous))
  for (const [tag, file] of filesOf(next)) {
    if (JSON.stringify(file) !== JSON.stringify(before.get(tag))) {
      await writeMessageFile(tag, file)
    }
  }
}

async function plan() {
  const query = await database()
  const drafts = await query<DraftRow>(
    "SELECT key, locale, text, base, saved_at FROM drafts ORDER BY locale, key"
  )
  const messages = readMessages()
  const result = planPublish(messages, drafts)
  const status =
    drafts.length === 0
      ? "nothing"
      : result.blocked.length > 0
        ? "blocked"
        : "ready"
  const lines = reportLines(result)
  console.log([`${drafts.length} draft(s): ${status}`, ...lines].join("\n"))
  output("status", status)
  output("summary", lines.join("\n"))
  if (status === "blocked") {
    console.log("::error title=Publish::The drafts above stop the publish")
    process.exitCode = 1
  }
  if (status !== "ready") return

  mkdirSync(workFile("work"), { recursive: true })
  await writeChanged(messages, result.messages)
  writeFileSync(workFile("settle.json"), JSON.stringify(settlement(result)))
  writeFileSync(workFile("requests.json"), JSON.stringify(result.requests))
  if (result.requests.length > 0) {
    writeFileSync(workFile("prompt.txt"), translationPrompt(result.requests))
  }
  output("translate", String(result.requests.length > 0))
  output("changed", String(result.publish.length > 0))
  output("message", commitMessage(result.publish))
}

async function translate(executionFile: string) {
  const requests = JSON.parse(
    readFileSync(workFile("requests.json"), "utf8")
  ) as TranslationRequest[]
  const messages = readMessages()
  const answer = answerFrom(JSON.parse(readFileSync(executionFile, "utf8")))
  await writeChanged(messages, withTranslations(messages, requests, answer))
  console.log(`${requests.length} translation(s) written`)
}

async function settle() {
  const drafts = JSON.parse(
    readFileSync(workFile("settle.json"), "utf8")
  ) as Settlement[]
  const query = await database()
  for (const { key, locale, saved_at, base } of drafts) {
    await query(
      "DELETE FROM drafts WHERE key = ?1 AND locale = ?2 AND saved_at = ?3",
      key,
      locale,
      saved_at
    )
    // A save made while the publish ran is still there, and now replaces the text just published
    if (base) {
      await query(
        "UPDATE drafts SET base = ?1 WHERE key = ?2 AND locale = ?3",
        base,
        key,
        locale
      )
    }
  }
  console.log(`${drafts.length} draft(s) settled`)
}

/** Discord's message flag that turns off link previews */
const SUPPRESS_EMBEDS = 1 << 2

/** The Workers' rules for notices (admin/src/notify.ts): no pings, no link previews, the webhook URL never logged */
async function notify() {
  const content = notice({
    outcome: outcomeOf({
      status: process.env.PREPARE_STATUS ?? "",
      commit: process.env.COMMIT_RESULT ?? "",
      committed: process.env.COMMITTED ?? "",
    }),
    lines: (process.env.SUMMARY ?? "").split("\n").filter(Boolean),
    url: `${env("GITHUB_SERVER_URL")}/${env("GITHUB_REPOSITORY")}/actions/runs/${env("GITHUB_RUN_ID")}`,
  })
  const response = await fetch(env("DISCORD_WEBHOOK_URL"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      content,
      allowed_mentions: { parse: [] },
      flags: SUPPRESS_EMBEDS,
    }),
  })
  if (!response.ok) throw new Error(`Discord answered HTTP ${response.status}`)
}

const COMMANDS: Record<string, (argument: string) => Promise<void>> = {
  plan,
  translate,
  settle,
  notify,
}

const [command = "", argument = ""] = process.argv.slice(2)
const run = Object.hasOwn(COMMANDS, command) ? COMMANDS[command] : undefined
if (!run) throw new Error(`Unknown command "${command}"`)
await run(argument)
