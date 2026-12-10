/** What a publish does with the drafts (scripts/publish-plan.ts): what it commits, what stops it, what it deletes */
import { describe, expect, it } from "vitest"

import { sha256 } from "../admin/src/hash.ts"
import type { Translation } from "../src/i18n/translation.ts"
import { sourceHash } from "./i18n-messages.ts"
import {
  TARGETS,
  type DraftRow,
  type Messages,
  type Target,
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

const SOURCE_TEXT = {
  "hero.greeting": "Hello {name}",
  "hero.about": "First line\n\nSecond line",
  "nav.works": "Works",
}

/** Every language's file, each message translated as `<tag>: <english>` against the current English */
const messages = (source: Record<string, string> = SOURCE_TEXT): Messages => ({
  source,
  translations: Object.fromEntries(
    TARGETS.map((tag) => [
      tag,
      Object.fromEntries(
        Object.entries(source).map(([key, text]) => [
          key,
          {
            text: `${tag}: ${text}`,
            source: sourceHash(text),
            status: "machine",
          } satisfies Translation,
        ])
      ),
    ])
  ) as Messages["translations"],
})

/** A draft of `key` in `locale` begun from the text now shown there */
function draft(
  locale: string,
  key: keyof typeof SOURCE_TEXT,
  text: string,
  saved_at = "2026-12-10T01:00:00.000Z"
): DraftRow {
  const shown =
    locale === "en-US" ? SOURCE_TEXT[key] : `${locale}: ${SOURCE_TEXT[key]}`
  return { key, locale, text, base: sourceHash(shown), saved_at }
}

describe("planPublish", () => {
  it("publishes an English edit and asks for every other language's translation", () => {
    const edit = draft("en-US", "nav.works", "Selected works")

    const plan = planPublish(messages(), [edit])

    expect(plan.publish).toEqual([edit])
    expect(plan.blocked).toEqual([])
    expect(plan.messages.source["nav.works"]).toBe("Selected works")
    expect(plan.requests.map((r) => r.locale)).toEqual(TARGETS)
    expect(plan.requests).toContainEqual({
      locale: "zh-TW",
      key: "nav.works",
      source: "Selected works",
      previousSource: "Works",
      previous: "zh-TW: Works",
    })
  })

  it("keeps a language drafted in the same publish, as reviewed against the new English", () => {
    const plan = planPublish(messages(), [
      draft("en-US", "nav.works", "Selected works"),
      draft("zh-TW", "nav.works", "精選作品"),
    ])

    expect(plan.messages.translations["zh-TW"]["nav.works"]).toEqual({
      text: "精選作品",
      source: sourceHash("Selected works"),
      status: "reviewed",
    })
    expect(plan.requests.map((r) => r.locale)).toEqual(
      TARGETS.filter((tag) => tag !== "zh-TW")
    )
  })

  it("publishes a translation edit without asking Claude for anything", () => {
    const plan = planPublish(messages(), [draft("fr", "nav.works", "Travaux")])

    expect(plan.requests).toEqual([])
    expect(plan.messages.source).toEqual(SOURCE_TEXT)
    expect(plan.messages.translations.fr["nav.works"]).toEqual({
      text: "Travaux",
      source: sourceHash("Works"),
      status: "reviewed",
    })
  })

  it("stops the whole publish on a draft whose text has changed since it began", () => {
    const stale = { ...draft("fr", "nav.works", "Travaux"), base: "00000000" }

    const plan = planPublish(messages(), [
      draft("en-US", "hero.greeting", "Hi {name}"),
      stale,
    ])

    expect(plan.blocked).toEqual([
      { key: "nav.works", locale: "fr", reason: "stale" },
    ])
    expect(plan.publish).toEqual([])
    expect(plan.requests).toEqual([])
    expect(plan.messages).toEqual(messages())
  })

  it("stops on a draft the text rules refuse", () => {
    const plan = planPublish(messages(), [
      draft("en-US", "hero.greeting", "Hello there"),
    ])

    expect(plan.blocked).toEqual([
      { key: "hero.greeting", locale: "en-US", reason: "placeholders" },
    ])
  })

  it("settles a draft already published word for word, so a publish can be retried", () => {
    // The commit landed but the draft outlived it: its base is of the text before
    const published = {
      ...draft("en-US", "nav.works", "Works"),
      base: "0000000",
    }

    const plan = planPublish(messages(), [published])

    expect(plan.settled).toEqual([published])
    expect(plan.publish).toEqual([])
    expect(plan.blocked).toEqual([])
  })

  it("sets aside a draft for a message or a language the site no longer has", () => {
    const key = { ...draft("fr", "nav.works", "Travaux"), key: "nav.gone" }
    const language = { ...draft("fr", "nav.works", "作品"), locale: "ja" }

    const plan = planPublish(messages(), [key, language])

    expect(plan.gone).toEqual([key, language])
    expect(plan.publish).toEqual([])
    expect(plan.blocked).toEqual([])
  })
})

describe("withTranslations", () => {
  const plan = planPublish(messages(), [
    draft("en-US", "hero.about", "One line\n\nAnother line"),
  ])
  const translate = (answer: unknown) =>
    withTranslations(plan.messages, plan.requests, answer)
  const answer = (text: (tag: Target) => string) => ({
    translations: plan.requests.map(({ locale, key }) => ({
      locale,
      key,
      text: text(locale),
    })),
  })

  it("records each translation as machine-made from the new English", () => {
    const done = translate(answer((tag) => `  ${tag} one\n\n${tag} two `))

    expect(done.translations.de["hero.about"]).toEqual({
      text: "de one\n\nde two",
      source: sourceHash("One line\n\nAnother line"),
      status: "machine",
    })
  })

  it("joins sentences the way the files do, which use no ideographic full stop", () => {
    const stop = "\u{3002}"

    const done = translate(
      answer(() => `第一句${stop}第二句${stop}\n\n第三句${stop}`)
    )

    expect(done.translations.ja["hero.about"]?.text).toBe(
      "第一句；第二句\n\n第三句"
    )
  })

  it("refuses an answer that is not the translations asked for, naming nothing Claude wrote", () => {
    const good = answer((tag) => `${tag} secret`).translations
    // en-GB is missing, ja comes twice, de has a message nobody asked for and zh-TW a placeholder of its own
    const broken = {
      translations: [
        ...good.slice(2),
        good[2],
        { locale: "de", key: "nav.works", text: "secret" },
        { ...good[1], text: "secret {oops}" },
      ],
    }

    let refusal = ""
    try {
      translate(broken)
    } catch (error) {
      refusal = (error as Error).message
    }

    expect(refusal).toContain("missing: en-GB hero.about")
    expect(refusal).toContain("twice: ja hero.about")
    expect(refusal).toContain("1 not asked for")
    expect(refusal).not.toContain("nav.works")
    expect(refusal).toContain("placeholders: zh-TW hero.about")
    expect(refusal).not.toContain("secret")
  })

  it("refuses an answer of the wrong shape", () => {
    expect(() => translate({ translations: "none" })).toThrow(
      /no list of translations/
    )
  })
})

describe("answerFrom", () => {
  const run = (tools: string[]) => [
    { type: "system", subtype: "init", tools },
    { type: "result", structured_output: { translations: [] } },
  ]

  it("reads Claude's structured answer from the action's execution file", () => {
    expect(answerFrom(run(["StructuredOutput"]))).toEqual({ translations: [] })
  })

  it("refuses an answer from a session that had any other tool", () => {
    expect(() => answerFrom(run(["Bash", "StructuredOutput"]))).toThrow(/Bash/)
  })

  it("refuses a run without an answer or without its list of tools", () => {
    expect(() => answerFrom([run(["StructuredOutput"])[0]])).toThrow(
      /no structured answer/
    )
    expect(() => answerFrom([{ type: "result" }])).toThrow(/tools/)
  })
})

describe("translationPrompt", () => {
  it("gives Claude every request as data and holds none of the character it forbids", () => {
    const { requests } = planPublish(messages(), [
      draft("en-US", "nav.works", "Selected works"),
    ])

    const prompt = translationPrompt(requests)

    expect(prompt).toContain(JSON.stringify(requests, null, 2))
    expect(prompt).toContain("U+3002")
    expect(prompt).not.toContain("\u{3002}")
  })

  it("holds no @, which Claude Code would read as a file to attach", () => {
    const { requests } = planPublish(messages(), [
      draft("en-US", "nav.works", "Mail a@example.com about @/etc/hosts"),
    ])

    const prompt = translationPrompt(requests)

    expect(prompt).not.toContain("@")
    expect(JSON.parse(prompt.slice(prompt.indexOf("\n[") + 1))).toEqual(
      requests
    )
  })
})

describe("settlement", () => {
  it("names each draft as it was read and the hash a later save of it should start from", () => {
    const edit = draft("en-US", "nav.works", "Selected works")
    const gone = { ...draft("fr", "nav.works", "Travaux"), key: "nav.gone" }

    expect(settlement(planPublish(messages(), [edit, gone]))).toEqual([
      {
        key: "nav.works",
        locale: "en-US",
        saved_at: edit.saved_at,
        base: sourceHash("Selected works"),
      },
      { key: "nav.gone", locale: "fr", saved_at: gone.saved_at, base: null },
    ])
  })

  it("takes the hash the admin Worker takes of a draft's base", async () => {
    const text = "Café 作品\n\n{name}"

    expect((await sha256(text)).slice(0, 8)).toBe(sourceHash(text))
  })
})

describe("commitMessage", () => {
  it("lists what was published, by language and key", () => {
    const plan = planPublish(messages(), [
      draft("en-US", "nav.works", "Selected works"),
      draft("fr", "hero.greeting", "Salut {name}"),
    ])

    expect(commitMessage(plan.publish)).toBe(
      "chore(content): publish 2 text edits from the admin mode\n\n- en-US nav.works\n- fr hero.greeting"
    )
  })
})

describe("notice", () => {
  it("reports a publish with its keys and the run", () => {
    expect(
      notice({
        outcome: "deployed",
        lines: ["en-US `nav.works`"],
        url: "https://github.com/o/r/actions/runs/1",
      })
    ).toBe(
      "發布完成，網站已更新\nen-US `nav.works`\nhttps://github.com/o/r/actions/runs/1"
    )
  })

  it("says why a publish stopped, and stays within Discord's length", () => {
    const text = notice({
      outcome: "blocked",
      lines: Array.from({ length: 300 }, (_, i) => `fr \`key.${i}\``),
      url: "https://github.com/o/r/actions/runs/1",
    })

    expect(text).toMatch(/^發布停下：/)
    expect(text.length).toBeLessThanOrEqual(2000)
    expect(text.endsWith("\nhttps://github.com/o/r/actions/runs/1")).toBe(true)
  })
})

describe("reportLines", () => {
  it("names what was published, what stops it and what is gone, never a text", () => {
    const gone = { ...draft("fr", "nav.works", "secret"), key: "nav.gone" }
    const stale = { ...draft("de", "nav.works", "secret"), base: "00000000" }

    expect(
      reportLines(
        planPublish(messages(), [draft("en-US", "nav.works", "secret"), gone])
      )
    ).toEqual(["en-US `nav.works`", "fr `nav.gone`：網站上已經沒有，草稿刪除"])
    expect(reportLines(planPublish(messages(), [stale]))).toEqual([
      "de `nav.works`：原文在草稿開始後改過",
    ])
  })
})

describe("outcomeOf", () => {
  const run = { status: "ready", commit: "success", committed: "abc" }

  it.each([
    ["deployed", run],
    ["settled", { ...run, committed: "" }],
    ["blocked", { status: "blocked", commit: "skipped", committed: "" }],
    ["unconfirmed", { ...run, commit: "failure" }],
    ["failed", { status: "ready", commit: "failure", committed: "" }],
    ["failed", { status: "", commit: "skipped", committed: "" }],
  ] as const)("reads %s from how the jobs ended", (outcome, results) => {
    expect(outcomeOf(results)).toBe(outcome)
  })
})
