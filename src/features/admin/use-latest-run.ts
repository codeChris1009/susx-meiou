import { useCallback, useEffect, useState } from "react"

import { latestPublish, type Run } from "./api"

/** How often a running publish is asked after, in milliseconds */
const EVERY = 15_000

/** What is known of the latest publish: not asked yet, no answer, or the answer, null before the first run */
type Latest = Run | null | "reading" | "unread"

/**
 * The latest publish, read when the panel opens and every few seconds while it runs; `onFinished` when a run the panel
 * was watching ends. `follow` takes up the run the button just started, which GitHub may not list yet
 */
export function useLatestRun(onFinished: () => void) {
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
    void latestPublish().then((result) =>
      result.ok ? see(result.data.run) : setLatest("unread")
    )
  }, [see])

  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => {
      void latestPublish().then((result) => {
        // A read that fails is tried again at the next turn
        if (!result.ok) return
        see(result.data.run)
        if (result.data.run?.state !== "running") onFinished()
      })
    }, EVERY)
    return () => clearInterval(timer)
  }, [running, see, onFinished])

  return { latest, watched, follow }
}
