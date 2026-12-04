/**
 * The speaker view's stopwatch, as plain state: time banked from earlier runs, and when the current run began (null
 * while paused). Pure, so pausing, resuming and resetting are tested without a clock.
 */
export interface Stopwatch {
  banked: number
  since: number | null
}

export const started = (now: number): Stopwatch => ({ banked: 0, since: now })

export const elapsed = ({ banked, since }: Stopwatch, now: number) =>
  banked + (since === null ? 0 : Math.max(now - since, 0))

export const paused = (watch: Stopwatch, now: number): Stopwatch => ({
  banked: elapsed(watch, now),
  since: null,
})

export const resumed = (watch: Stopwatch, now: number): Stopwatch =>
  watch.since === null ? { banked: watch.banked, since: now } : watch

/** Back to zero, still running if it was */
export const reset = (watch: Stopwatch, now: number): Stopwatch => ({
  banked: 0,
  since: watch.since === null ? null : now,
})

/** 754 000 ms → "12:34"; an hour or more → "1:02:03" */
export function clock(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  const two = (n: number) => String(n).padStart(2, "0")
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`
}
