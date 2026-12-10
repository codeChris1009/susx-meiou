import { type ReactNode, useState } from "react"

import { type Failure, type Result, signInUrl } from "./api"
import { explain, needsSignIn } from "./format"

/** A call's result: a line while it is on its way, what went wrong when it failed, else `children` with the data */
export function Outcome<T>({
  result,
  children,
}: {
  result: Result<T> | null
  children: (data: T) => ReactNode
}) {
  if (result === null) {
    return (
      <p role="status" className="admin-quiet">
        讀取中
      </p>
    )
  }
  if (!result.ok) return <Trouble failure={result.failure} />
  return children(result.data)
}

/** A choice of how many days back a panel looks */
export function PeriodField({
  periods,
  days,
  onChange,
}: {
  periods: readonly number[]
  days: number
  onChange: (days: number) => void
}) {
  return (
    <label className="admin-field admin-period">
      <span>期間</span>
      <select
        value={days}
        onChange={(e) => onChange(Number(e.target.value))}
        className="admin-input"
      >
        {periods.map((n) => (
          <option key={n} value={n}>
            最近 {n} 天
          </option>
        ))}
      </select>
    </label>
  )
}

/** What went wrong, with a way to sign in again when that could fix it */
export function Trouble({ failure }: { failure: Failure }) {
  return (
    <p role="alert" className="admin-trouble">
      {explain(failure)}
      {needsSignIn(failure) && (
        <>
          {" "}
          <a href={signInUrl(location.href)}>重新登入</a>
        </>
      )}
    </p>
  )
}

/**
 * A button for a step worth a second thought, as it throws text away or publishes it: the first press asks, the second
 * does it, and leaving it lets go
 */
export function Confirm({
  label,
  disabled,
  onConfirm,
}: {
  label: string
  disabled: boolean
  onConfirm: () => void
}) {
  const [asking, setAsking] = useState(false)
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        setAsking(!asking)
        if (asking) onConfirm()
      }}
      onBlur={() => setAsking(false)}
      className="admin-small pressable"
    >
      {asking ? `${label}：再按一次確定` : label}
    </button>
  )
}

const COPY = { idle: "複製", copied: "已複製", failed: "沒複製到，請手動選取" }

/** Copies `text` to the clipboard, and says whether it did */
export function Copy({ text }: { text: string }) {
  const [state, setState] = useState<keyof typeof COPY>("idle")
  return (
    <button
      type="button"
      onClick={() =>
        void navigator.clipboard.writeText(text).then(
          () => setState("copied"),
          () => setState("failed")
        )
      }
      className="admin-small pressable"
    >
      {COPY[state]}
    </button>
  )
}
