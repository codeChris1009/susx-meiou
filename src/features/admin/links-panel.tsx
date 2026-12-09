import { type FormEvent, useCallback, useState } from "react"
import { ArrowLeft } from "lucide-react"

import { actionVariants } from "@/components/action"

import {
  type Failure,
  LABEL_LENGTH,
  type Link,
  type NewLink,
  type Visit,
  createLink,
  links,
  trackingUrl,
  visits,
} from "./api"
import { duration, eventLabel, networkLabel, when } from "./format"
import { Copy, Outcome, Trouble } from "./parts"
import { useCall } from "./use-call"

/** The tracking links (docs/cv-site-design.md §14): make one to send, and see where each one's visits went */
export function LinksPanel() {
  const [list, reload] = useCall(links)
  const [made, setMade] = useState<NewLink | null>(null)
  const [chosen, setChosen] = useState<Link | null>(null)

  if (chosen) {
    return <LinkVisits link={chosen} onBack={() => setChosen(null)} />
  }
  return (
    <>
      <NewLinkForm
        onMade={(link) => {
          setMade(link)
          reload()
        }}
      />
      {made && (
        <p role="status" className="admin-made">
          新連結 <span className="admin-url">{made.url}</span>
          <Copy text={made.url} />
        </p>
      )}
      <Outcome result={list}>
        {(rows) =>
          rows.length === 0 ? (
            <p className="admin-quiet">還沒有追蹤連結</p>
          ) : (
            <ul className="admin-list">
              {rows.map((link) => (
                <li key={link.code}>
                  <button
                    type="button"
                    onClick={() => setChosen(link)}
                    className="admin-row pressable"
                  >
                    <span className="admin-title">{link.label}</span>
                    <span className="admin-meta">
                      {[
                        link.code,
                        `${link.visits} 次造訪`,
                        link.first_opened_at
                          ? `第一次開啟 ${when(link.first_opened_at)}`
                          : "還沒有人開過",
                        `建立於 ${when(link.created_at)}`,
                      ].join(" · ")}
                    </span>
                    {link.companies && (
                      <span className="admin-meta">{link.companies}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )
        }
      </Outcome>
    </>
  )
}

function NewLinkForm({ onMade }: { onMade: (link: NewLink) => void }) {
  const [sending, setSending] = useState(false)
  const [failure, setFailure] = useState<Failure | null>(null)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const label = new FormData(form).get("label")
    if (typeof label !== "string") return
    setSending(true)
    // meiou-admin trims the label and refuses an empty one; its 400 shows here as the reason
    const result = await createLink(label)
    setSending(false)
    if (!result.ok) return setFailure(result.failure)
    setFailure(null)
    form.reset()
    onMade(result.data)
  }

  return (
    <form
      onSubmit={(e) => void submit(e)}
      aria-busy={sending}
      className="admin-form"
    >
      <label className="admin-field">
        <span>標籤：只有你看得到，連結本身只帶隨機代碼</span>
        <input
          name="label"
          required
          maxLength={LABEL_LENGTH}
          autoComplete="off"
          placeholder="Google · SWE · 2026-12"
          className="admin-input"
        />
      </label>
      <button
        type="submit"
        disabled={sending}
        className={actionVariants({ tone: "solid" })}
      >
        建立
      </button>
      {failure && <Trouble failure={failure} />}
    </form>
  )
}

function LinkVisits({ link, onBack }: { link: Link; onBack: () => void }) {
  const load = useCallback(() => visits(link.code), [link.code])
  const [result] = useCall(load)
  const url = trackingUrl(link.code)

  return (
    <>
      <button type="button" onClick={onBack} className="admin-back pressable">
        <ArrowLeft aria-hidden className="size-4" />
        全部連結
      </button>
      <div className="admin-list">
        <h3 className="admin-title">{link.label}</h3>
        <p className="admin-made">
          <span className="admin-url admin-meta">{url}</span>
          <Copy text={url} />
        </p>
      </div>
      <Outcome result={result}>
        {(rows) =>
          rows.length === 0 ? (
            <p className="admin-quiet">還沒有人用這個連結來過</p>
          ) : (
            <ol className="admin-list">
              {rows.map((visit, i) => (
                <VisitCard key={`${visit.started_at} ${i}`} visit={visit} />
              ))}
            </ol>
          )
        }
      </Outcome>
    </>
  )
}

/** One visit: where it came from, then its events in order, each with its time of day */
function VisitCard({ visit }: { visit: Visit }) {
  return (
    <li className="admin-card">
      <p className="admin-title">{visit.organization ?? "不知道是哪個網路"}</p>
      <p className="admin-meta">
        {[
          when(visit.started_at),
          networkLabel(visit.network),
          visit.country,
          visit.locale,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {visit.events.length > 0 && (
        <ol className="admin-events">
          {visit.events.map((event, i) => (
            <li key={`${event.at} ${i}`}>
              {[
                when(event.at).slice(-5),
                eventLabel(event.type),
                event.target,
                event.ms === null ? null : duration(event.ms),
              ]
                .filter(Boolean)
                .join(" · ")}
            </li>
          ))}
        </ol>
      )}
    </li>
  )
}
