import { useCallback, useEffect, useState } from "react"

import { type latestPublish, type Run } from "./api"

/** How often a run that is going is asked after, in milliseconds */
const EVERY = 15_000

/** What is known of the latest run: not asked yet, no answer, or the answer, null before the first run */
export type Latest = Run | null | "reading" | "unread"

const nothing = () => {}

/**
 * A workflow's latest run, as `read` answers it: read when the panel opens and every few seconds while it runs;
 * `onFinished` when a run the panel was watching ends. `follow` takes up the run the button just started, which GitHub
 * may not list yet. Both functions must keep their identity from one render to the next
 */
export function useLatestRun(
  read: typeof latestPublish,
  onFinished: () => void = nothing
) {
  const [latest, setLatest] = useState<Latest>("reading")
  const [watched, setWatched] = useState(false)
  const running = typeof latest === "object" && latest?.state === "running"

  const see = useCallback((run: Run | null) => {
    setLatest(run)
    if (run?.state === "running") setWatched(true)
  }, [])
  const follow = useCallback(
    (url: string) => see({ url, state: "running" }),
    [see]
  )

  useEffect(() => {
    void read().then((result) =>
      result.ok ? see(result.data.run) : setLatest("unread")
    )
  }, [read, see])

  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => {
      void read().then((result) => {
        // A read that fails is tried again at the next turn
        if (!result.ok) return
        see(result.data.run)
        if (result.data.run?.state !== "running") onFinished()
      })
    }, EVERY)
    return () => clearInterval(timer)
  }, [running, read, see, onFinished])

  return { latest, watched, follow }
}
