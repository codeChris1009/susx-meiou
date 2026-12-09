import { describe, expect, it } from "vitest"
import { sqlite } from "../test/sqlite"
import { drafts, publishedText, saveDraft } from "./drafts"
import { sha256 } from "./hash"
import { firstSeen, writeDraft } from "./store"

const AT = new Date("2026-12-09T12:00:00.000Z")
const LATER = new Date("2026-12-09T12:05:00.000Z")
/** An Access token as the Worker receives it; D1 keeps only its SHA-256 */
const TOKEN = "header.payload.signature"
/** A message every page has, of one line and no placeholders */
const KEY = "meta.title"

/** A database where `TOKEN` has signed in, as the Worker records before any route runs */
async function signedIn() {
  const db = sqlite()
  await firstSeen(db, TOKEN, {}, AT)
  return db
}

const saves = (db: ReturnType<typeof sqlite>) =>
  db.raw
    .prepare("SELECT key, locale, text, login, at FROM draft_saves ORDER BY id")
    .all()

describe("publishedText", () => {
  it("reads the source's text in en-US and a translation's in its language", () => {
    expect(publishedText(KEY, "en-US")).toMatch(/\S/)
    expect(publishedText(KEY, "zh-TW")).toMatch(/\S/)
    expect(publishedText(KEY, "zh-TW")).not.toBe(publishedText(KEY, "en-US"))
  })

  it("has nothing for a language the site does not publish, or a message it does not have", () => {
    expect(publishedText(KEY, "ja")).toBeNull()
    expect(publishedText(KEY, "xx")).toBeNull()
    expect(publishedText("meta.nothing", "en-US")).toBeNull()
    for (const key of ["constructor", "__proto__", "toString"]) {
      expect(publishedText(key, "en-US"), key).toBeNull()
      expect(publishedText(key, "fr"), key).toBeNull()
    }
  })
})

describe("saveDraft", () => {
  it("keeps a draft beside the text it replaces, and records the save with the sign-in that made it", async () => {
    const db = await signedIn()
    const published = publishedText(KEY, "zh-TW") ?? ""
    expect(
      await saveDraft(
        db,
        { key: KEY, locale: "zh-TW", text: `${published} 草稿` },
        TOKEN,
        AT
      )
    ).toBeNull()
    expect(await drafts(db)).toEqual([
      {
        key: KEY,
        locale: "zh-TW",
        text: `${published} 草稿`,
        saved_at: AT.toISOString(),
        published,
        stale: false,
      },
    ])
    expect(saves(db)).toEqual([
      {
        key: KEY,
        locale: "zh-TW",
        text: `${published} 草稿`,
        login: await sha256(TOKEN),
        at: AT.toISOString(),
      },
    ])
  })

  it("keeps the base a draft began with when it is saved again", async () => {
    const db = await signedIn()
    const published = publishedText(KEY, "en-US") ?? ""
    await saveDraft(db, { key: KEY, locale: "en-US", text: "One" }, TOKEN, AT)
    // As if the published text had changed after the draft began
    db.raw.exec("UPDATE drafts SET base = '00000000'")
    await saveDraft(
      db,
      { key: KEY, locale: "en-US", text: "Two" },
      TOKEN,
      LATER
    )
    expect(await drafts(db)).toEqual([
      {
        key: KEY,
        locale: "en-US",
        text: "Two",
        saved_at: LATER.toISOString(),
        published,
        stale: true,
      },
    ])
  })

  it("drops the draft when the published text is put back, and records that save without a text", async () => {
    const db = await signedIn()
    const published = publishedText(KEY, "fr") ?? ""
    await saveDraft(
      db,
      { key: KEY, locale: "fr", text: "Brouillon" },
      TOKEN,
      AT
    )
    expect(
      await saveDraft(
        db,
        { key: KEY, locale: "fr", text: published },
        TOKEN,
        LATER
      )
    ).toBeNull()
    expect(await drafts(db)).toEqual([])
    expect(saves(db).map((save) => save.text)).toEqual(["Brouillon", null])
  })

  it.each([
    ["a language the site does not publish", { locale: "ja" }, "locale"],
    ["a language it does not have", { locale: "xx" }, "locale"],
    ["a message it does not have", { key: "meta.nothing" }, "key"],
    ["a name from Object's prototype", { key: "constructor" }, "key"],
    ["a flawed text", { text: "標題\u{3002}" }, "period"],
    ["a placeholder the message lacks", { text: "{name}" }, "placeholders"],
  ])("refuses %s and writes nothing", async (_, change, refusal) => {
    const db = await signedIn()
    expect(
      await saveDraft(
        db,
        { key: KEY, locale: "zh-TW", text: "標題", ...change },
        TOKEN,
        AT
      )
    ).toBe(refusal)
    expect(await drafts(db)).toEqual([])
    expect(saves(db)).toEqual([])
  })
})

describe("drafts", () => {
  it("lists the latest saved first, and a message the site no longer has as stale with nothing published", async () => {
    const db = await signedIn()
    await saveDraft(db, { key: KEY, locale: "de", text: "Entwurf" }, TOKEN, AT)
    db.raw.exec(`
      INSERT INTO drafts (key, locale, text, base, saved_at)
      VALUES ('case.gone.title', 'en-US', 'Gone', 'abcdef12', '${LATER.toISOString()}')
    `)
    expect(await drafts(db)).toEqual([
      expect.objectContaining({
        key: "case.gone.title",
        published: null,
        stale: true,
      }),
      expect.objectContaining({ key: KEY, locale: "de", stale: false }),
    ])
  })
})

describe("writeDraft", () => {
  it("writes neither the draft nor its record when either fails", async () => {
    const db = await signedIn()
    const draft = { key: KEY, locale: "it", text: "Bozza", base: "abcdef12" }
    // A sign-in D1 never recorded: the record's reference to it fails
    await expect(writeDraft(db, draft, "unknown", AT)).rejects.toThrow()
    // A base of the wrong length: the draft fails after its record went in
    await expect(
      writeDraft(db, { ...draft, base: "short" }, TOKEN, AT)
    ).rejects.toThrow()
    expect(await drafts(db)).toEqual([])
    expect(saves(db)).toEqual([])
  })
})
