import { useEffect, useState } from "react"

import { type Draft, type Failure, publishDrafts, saveDraft } from "./api"
import { publishNote, when } from "./format"
import { Confirm, Trouble } from "./parts"
import { stopsPublish } from "./use-drafts"
import { useLatestRun } from "./use-latest-run"

/**
 * Every draft, in every language, against the text it would replace, the latest saved first, under the button that
 * publishes them. A draft goes back to the published text from here; one whose key is gone from the site cannot, since
 * the API only saves keys the site has
 */
export function DraftsPanel({
  drafts,
  failure,
  onOpen,
  onSaved,
}: {
  drafts: readonly Draft[]
  failure: Failure | null
  onOpen: () => void
  onSaved: (drafts: readonly Draft[]) => void
}) {
  // The content mounts each time the panel opens, and reads the list afresh, as the other panels do
  useEffect(onOpen, [onOpen])

  if (failure) return <Trouble failure={failure} />
  // Publish stays when the list is empty: a run deletes its drafts before the site has the new text
  return (
    <>
      <Publish drafts={drafts} onFinished={onOpen} />
      {drafts.length === 0 ? (
        <p className="admin-quiet">
          沒有草稿：打開編輯模式，點頁面上的文字開始
        </p>
      ) : (
        <ul className="admin-list">
          {drafts.map((draft) => (
            <DraftCard
              key={`${draft.locale} ${draft.key}`}
              draft={draft}
              onSaved={onSaved}
            />
          ))}
        </ul>
      )}
    </>
  )
}

type Sending =
  | { readonly phase: "idle" | "sending" }
  | { readonly phase: "failed"; readonly failure: Failure }

/**
 * Publishes every saved draft. The list below is the one look they get: nobody reviews the translations on the way.
 * The button rests while a publish runs, and until the panel has heard whether one does
 */
function Publish({
  drafts,
  onFinished,
}: {
  drafts: readonly Draft[]
  onFinished: () => void
}) {
  const [sending, setSending] = useState<Sending>({ phase: "idle" })
  const { latest, watched, follow } = useLatestRun(onFinished)
  const stopping = drafts.filter(stopsPublish).length
  const run = typeof latest === "object" ? latest : null
  const note = run && publishNote(run.state, watched)

  const send = async () => {
    setSending({ phase: "sending" })
    const result = await publishDrafts()
    if (result.ok) {
      follow(result.data.url)
      setSending({ phase: "idle" })
    } else {
      setSending({ phase: "failed", failure: result.failure })
    }
  }

  return (
    <div className="admin-publish">
      {drafts.length > 0 && (
        <>
          <p className="admin-quiet">
            下面的草稿會一起發布：en-US 改過的鍵由 Claude
            翻成其他語言，不再審稿；約 5 分鐘後上線，結果發到 Discord
          </p>
          {stopping > 0 && (
            <p className="admin-trouble">
              有 {stopping} 筆草稿的原文改過了，先把它們放回原文才能發布
            </p>
          )}
          <Confirm
            label={`發布 ${drafts.length} 筆草稿`}
            disabled={
              stopping > 0 ||
              sending.phase === "sending" ||
              latest === "reading" ||
              run?.state === "running"
            }
            onConfirm={() => void send()}
          />
        </>
      )}
      {run && note && (
        <p role="status">
          {note.text}，
          <a href={run.url} target="_blank" rel="noreferrer">
            {note.link}
          </a>
        </p>
      )}
      {latest === "unread" && (
        <p className="admin-quiet">讀不到上次發布的狀態</p>
      )}
      {sending.phase === "failed" && <Trouble failure={sending.failure} />}
    </div>
  )
}

type Revert =
  | { readonly phase: "idle" | "saving" }
  | { readonly phase: "failed"; readonly failure: Failure }

function DraftCard({
  draft,
  onSaved,
}: {
  draft: Draft
  onSaved: (drafts: readonly Draft[]) => void
}) {
  const [revert, setRevert] = useState<Revert>({ phase: "idle" })
  const { published } = draft

  // The published text itself drops the draft; the list that comes back no longer has this card
  const send = async (text: string) => {
    setRevert({ phase: "saving" })
    const result = await saveDraft(draft.key, draft.locale, text)
    if (result.ok) onSaved(result.data)
    else setRevert({ phase: "failed", failure: result.failure })
  }

  return (
    <li className="admin-card">
      <p className="admin-meta">
        <span className="admin-key">{draft.key}</span> · {draft.locale} ·{" "}
        {when(draft.saved_at)}
      </p>
      {published === null ? (
        <p className="admin-trouble">網站上已經沒有這個鍵，不能放回原文</p>
      ) : (
        stopsPublish(draft) && (
          <p className="admin-trouble">
            原文在草稿開始之後改過了，發布時會停下
          </p>
        )
      )}
      <dl className="admin-compare">
        {published !== null && (
          <div>
            <dt>原文</dt>
            <dd className="admin-body admin-original">{published}</dd>
          </div>
        )}
        <div>
          <dt>草稿</dt>
          <dd className="admin-body">{draft.text}</dd>
        </div>
      </dl>
      {published !== null && (
        <div className="admin-actions">
          <Confirm
            label="放回原文"
            disabled={revert.phase === "saving"}
            onConfirm={() => void send(published)}
          />
        </div>
      )}
      {revert.phase === "failed" && <Trouble failure={revert.failure} />}
    </li>
  )
}
