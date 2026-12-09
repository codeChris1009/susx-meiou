import { useEffect, useState } from "react"

import type { Result } from "./api"

interface Answer<T> {
  readonly load: () => Promise<Result<T>>
  readonly round: number
  readonly result: Result<T>
}

/**
 * Calls `load` when the component mounts, again whenever `load` changes (keep it stable with useCallback), and on
 * `reload`. The result is null while a call is on its way; the answer to a call that has been replaced is dropped.
 */
export function useCall<T>(
  load: () => Promise<Result<T>>
): readonly [Result<T> | null, () => void] {
  const [round, setRound] = useState(0)
  const [answer, setAnswer] = useState<Answer<T> | null>(null)
  useEffect(() => {
    let live = true
    void load().then((result) => {
      if (live) setAnswer({ load, round, result })
    })
    return () => {
      live = false
    }
  }, [load, round])
  const current =
    answer?.load === load && answer.round === round ? answer.result : null
  return [current, () => setRound((n) => n + 1)]
}
