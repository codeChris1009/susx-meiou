import { useEffect, useState } from "react"

import { type Draft, type Failure, saveDraft } from "./api"
import { when } from "./format"
import { Confirm, Trouble } from "./parts"

/**
 * Every draft, in every language, against the text it would replace, the latest saved first. A draft goes back to the
 * published text from here; one whose key is gone from the site cannot, since the API only saves keys the site has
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
  if (drafts.length === 0) {
    return (
      <p className="admin-quiet">沒有草稿：打開編輯模式，點頁面上的文字開始</p>
    )
  }
  return (
    <ul className="admin-list">
      {drafts.map((draft) => (
        <DraftCard
          key={`${draft.locale} ${draft.key}`}
          draft={draft}
          onSaved={onSaved}
        />
      ))}
    </ul>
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
        draft.stale && (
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
