import { useCallback, useState } from "react"

import { MESSAGE_RETENTION_DAYS } from "@/features/privacy/notice"

import { messages } from "./api"
import { when } from "./format"
import { Outcome } from "./parts"
import { useCall } from "./use-call"

/** How far back the panel looks, in days; the last is everything the API still keeps */
const PERIODS = [30, 90, MESSAGE_RETENTION_DAYS] as const

/** The contact form's messages (features/contact), newest first, as plain text */
export function MessagesPanel() {
  const [days, setDays] = useState<number>(PERIODS[0])
  const load = useCallback(() => messages(days), [days])
  const [result] = useCall(load)

  return (
    <>
      <label className="admin-field admin-period">
        <span>期間</span>
        <select
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          className="admin-input"
        >
          {PERIODS.map((n) => (
            <option key={n} value={n}>
              最近 {n} 天
            </option>
          ))}
        </select>
      </label>
      <Outcome result={result}>
        {(rows) =>
          rows.length === 0 ? (
            <p className="admin-quiet">這段期間沒有訊息</p>
          ) : (
            <ol className="admin-list">
              {rows.map((message) => (
                <li key={message.id} className="admin-card">
                  <p className="admin-title">
                    {message.company
                      ? `${message.name} · ${message.company}`
                      : message.name}
                  </p>
                  <p className="admin-meta">
                    {[when(message.received_at), message.email, message.locale]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <p className="admin-body">{message.body}</p>
                </li>
              ))}
            </ol>
          )
        }
      </Outcome>
    </>
  )
}
