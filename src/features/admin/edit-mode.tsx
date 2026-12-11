import { useEffect, useEffectEvent, useId, useState } from "react"
import { ArrowLeft, X } from "lucide-react"

import { useI18n, useMessages } from "@/i18n/i18n"
import { localeOf } from "@/i18n/locales"
import { flawOf, placeholders } from "@/i18n/text"

import { type Draft, type Failure, saveDraft } from "./api"
import { refusalText, when } from "./format"
import { Confirm, Trouble } from "./parts"
import { patternsOf, pick, plain } from "./pick"
import type { Typing } from "./use-drafts"

/**
 * What a click in the edit mode leaves to itself: the admin mode's own interface, and the other choice of a switch,
 * which still switches, so that what it shows can be edited too
 */
const LEFT_ALONE =
  ".admin-bar, .admin-dialog, .admin-editor, .segmented-item[aria-pressed='false']"

/** The most keys a search lists */
const LISTED = 40

/**
 * The edit mode (docs/cv-site-design.md §7, 編輯模式). A click on the page's text opens it in the editor in place of
 * what the click would do, and a search finds what a click cannot reach, such as a title read aloud. It edits the
 * page's language; what Alan types shows on the page as he types, and saving keeps it as a draft in D1
 */
export function EditMode({
  drafts,
  typing,
  onTyping,
  onSaved,
  onClose,
}: {
  drafts: readonly Draft[]
  typing: Typing | null
  onTyping: (typing: Typing | null) => void
  onSaved: (drafts: readonly Draft[]) => void
  onClose: () => void
}) {
  const { locale } = useI18n()
  const { published, shown } = useMessages()
  const texts: Readonly<Record<string, string>> = shown
  const heading = useId()
  const [key, setKey] = useState<string | null>(null)
  /** The keys the last click found, none when no message reads as its text; null after a search */
  const [found, setFound] = useState<readonly string[] | null>(null)
  const [query, setQuery] = useState("")
  /** Whether a click came while there were unsaved changes, and was let go */
  const [held, setHeld] = useState(false)

  const onPick = useEffectEvent((target: Element) => {
    if (typing) return setHeld(true)
    const keys = pick(target, patternsOf(shown))?.keys ?? []
    setHeld(false)
    setQuery("")
    setKey(keys.length === 1 ? keys[0]! : null)
    setFound(keys.length === 1 ? null : keys)
  })

  useEffect(() => {
    const root = document.documentElement
    root.dataset.adminEditing = ""
    const onClick = (event: MouseEvent) => {
      const { target } = event
      if (!(target instanceof Element) || target.closest(LEFT_ALONE)) return
      // The click picks text: a link does not open and a button does not press
      event.preventDefault()
      event.stopPropagation()
      onPick(target)
    }
    window.addEventListener("click", onClick, true)
    return () => {
      window.removeEventListener("click", onClick, true)
      delete root.dataset.adminEditing
    }
  }, [])

  const drafted = new Set(
    drafts.filter((d) => d.locale === locale).map((d) => d.key)
  )
  const search = plain(query).toLowerCase()
  const listed =
    found ??
    (search === ""
      ? []
      : Object.keys(texts).filter(
          (k) =>
            k.toLowerCase().includes(search) ||
            plain(texts[k] ?? "")
              .toLowerCase()
              .includes(search)
        ))

  return (
    <section lang="zh-TW" aria-labelledby={heading} className="admin-editor">
      <div className="admin-head">
        <h2 id={heading}>編輯文字</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="結束編輯模式"
          title="結束編輯模式"
          className="admin-icon pressable"
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>
      {key !== null && Object.hasOwn(published, key) ? (
        <Editor
          key={`${locale} ${key}`}
          name={key}
          locale={locale}
          published={(published as Readonly<Record<string, string>>)[key]!}
          draft={drafts.find((d) => d.key === key && d.locale === locale)}
          held={held && typing !== null}
          onTyping={onTyping}
          onSaved={onSaved}
          onBack={() => setKey(null)}
        />
      ) : (
        <>
          <p className="admin-quiet">
            點頁面上的文字，或搜尋這一頁的文字（{localeOf(locale).name}）
          </p>
          {found?.length === 0 && (
            <p role="status" className="admin-note">
              這段文字對應不到訊息檔：可能寫在程式裡（專案清單、專有名詞、網站名稱），或試試搜尋
            </p>
          )}
          {found && found.length > 1 && (
            <p role="status" className="admin-note">
              這段文字對應 {found.length} 個鍵，選一個
            </p>
          )}
          <label className="admin-field">
            <span>搜尋鍵或文字</span>
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setFound(null)
              }}
              className="admin-input"
            />
          </label>
          {listed.length > 0 && (
            <ul className="admin-list">
              {listed.slice(0, LISTED).map((k) => (
                <li key={k}>
                  <button
                    type="button"
                    onClick={() => setKey(k)}
                    className="admin-row"
                  >
                    <span className="admin-key">
                      {k}
                      {drafted.has(k) && (
                        <span className="admin-tag">草稿</span>
                      )}
                    </span>
                    <span className="admin-meta">
                      {snippet(texts[k] ?? "")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {listed.length > LISTED && (
            <p className="admin-quiet">
              還有 {listed.length - LISTED} 個，多打幾個字縮小範圍
            </p>
          )}
          {found === null && search !== "" && listed.length === 0 && (
            <p className="admin-quiet">這一頁沒有符合的文字</p>
          )}
        </>
      )}
    </section>
  )
}

/** The first line's worth of a text, for a list */
function snippet(text: string): string {
  const chars = Array.from(plain(text))
  return chars.length > 80 ? `${chars.slice(0, 80).join("")}…` : chars.join("")
}

type Save =
  | { readonly phase: "idle" | "saving" }
  | { readonly phase: "saved"; readonly drafted: boolean }
  | { readonly phase: "failed"; readonly failure: Failure }

/**
 * The editor's text once the key's saved text moves: the editor saves a draft, or while it is open the drafts panel
 * puts one back or reads the list again with another tab's change. A text Alan has not changed since follows it, and
 * what he typed stays; white space at the ends is no change, as saving trims it
 */
export function follow(
  text: string,
  { from, to }: { readonly from: string; readonly to: string }
): string {
  return text.trim() === from ? to : text
}

/** One key's text in the page's language: the published text above, the draft or new text below */
function Editor({
  name,
  locale,
  published,
  draft,
  held,
  onTyping,
  onSaved,
  onBack,
}: {
  name: string
  locale: string
  published: string
  draft: Draft | undefined
  held: boolean
  onTyping: (typing: Typing | null) => void
  onSaved: (drafts: readonly Draft[]) => void
  onBack: () => void
}) {
  const saved = draft?.text ?? published
  const [text, setText] = useState(saved)
  const [save, setSave] = useState<Save>({ phase: "idle" })
  // The saved text as the last render saw it. When it moves, the text follows in this render, before the page shows
  // a stale box (react.dev, useState: storing information from previous renders)
  const [seen, setSeen] = useState(saved)
  if (seen !== saved) {
    setSeen(saved)
    const followed = follow(text, { from: seen, to: saved })
    if (followed !== text) {
      setText(followed)
      // What the last save said is about a text that is no longer there
      setSave({ phase: "idle" })
    }
  }
  // What would be saved: the ends' white space cannot be seen, and the rules turn it down
  const next = text.trim()
  const changed = next !== saved
  const flaw = flawOf(next, published)
  const kept = [...new Set(placeholders(published))]
  const busy = save.phase === "saving"

  // Leaving drops what was typed and not saved, from the page too
  useEffect(() => () => onTyping(null), [onTyping])

  const change = (value: string) => {
    setText(value)
    setSave({ phase: "idle" })
    const typed = value.trim()
    onTyping(typed === saved ? null : { key: name, locale, text: typed })
  }

  const send = async (value: string) => {
    setSave({ phase: "saving" })
    const result = await saveDraft(name, locale, value)
    if (!result.ok) return setSave({ phase: "failed", failure: result.failure })
    onSaved(result.data)
    onTyping(null)
    setText(value)
    setSave({
      phase: "saved",
      drafted: result.data.some((d) => d.key === name && d.locale === locale),
    })
  }

  return (
    <>
      <button type="button" onClick={onBack} className="admin-back">
        <ArrowLeft aria-hidden className="size-4" />
        回到搜尋
      </button>
      <p className="admin-meta">
        <span className="admin-key">{name}</span> · {locale}
      </p>
      {draft?.stale && (
        <p className="admin-trouble">
          原文在這份草稿開始之後改過了，發布時會停下：對照下面的原文再存一次
        </p>
      )}
      <div className="admin-field">
        <span>原文</span>
        <p className="admin-body admin-original">{published}</p>
      </div>
      <label className="admin-field">
        <span>{draft ? `草稿，${when(draft.saved_at)} 存的` : "改成"}</span>
        <textarea
          value={text}
          onChange={(e) => change(e.target.value)}
          rows={Math.min(12, Math.max(3, text.split("\n").length + 1))}
          className="admin-input admin-text"
        />
      </label>
      {kept.length > 0 && (
        <p className="admin-meta">
          要保留：{kept.map((n) => `{${n}}`).join(" ")}
        </p>
      )}
      {flaw && (
        <p role="status" className="admin-trouble">
          {refusalText(flaw)}
        </p>
      )}
      {held && (
        <p role="status" className="admin-note">
          有還沒儲存的修改：先儲存或取消修改，再點別的文字
        </p>
      )}
      {save.phase === "failed" && <Trouble failure={save.failure} />}
      {save.phase === "saved" && !changed && (
        <p role="status" className="admin-quiet">
          {save.drafted ? "已存成草稿" : "已放回原文，草稿刪掉了"}
        </p>
      )}
      <div className="admin-actions">
        <button
          type="button"
          disabled={!changed || flaw !== null || busy}
          onClick={() => void send(next)}
          className="admin-small pressable"
        >
          儲存草稿
        </button>
        {changed && (
          <button
            type="button"
            disabled={busy}
            onClick={() => change(saved)}
            className="admin-small pressable"
          >
            取消修改
          </button>
        )}
        {draft && (
          <Confirm
            label="放回原文"
            disabled={busy}
            onConfirm={() => void send(published)}
          />
        )}
      </div>
    </>
  )
}
