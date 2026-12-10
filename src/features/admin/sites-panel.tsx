import { useEffect, useState } from "react"

import { featured, practice } from "@/content"
import taken from "@/data/shots.json"
import type { Section } from "@/features/projects/placement"
import { setPlacements, useShowcase } from "@/features/projects/use-showcase"
import { SHOT, shotPath } from "@/lib/assets"
import { isStale, NEEDS_GPU, type Pictured, type Taken } from "@/lib/pictures"
import { site } from "@/site"

import {
  type Failure,
  latestPictures,
  place,
  placements,
  takePictures,
} from "./api"
import { picturesNote, when } from "./format"
import { Confirm, RunStatus, type Sending, Trouble } from "./parts"
import { useLatestRun } from "./use-latest-run"

/** Every live site and this one, as of the deploy that served the page; moving one leaves the order as it is */
const SITES: readonly (Pictured & { title: string })[] = [
  ...[...featured, ...practice].map(({ repo, title, pushedAt }) => ({
    repo,
    title,
    pushedAt,
  })),
  { repo: site.repo, title: "本站（作品集）" },
]
const TAKEN: Taken = taken
const SECTIONS: readonly (readonly [Section, string])[] = [
  ["work", "Works"],
  ["practice", "Practice"],
]

/**
 * Every live site: which of the front page's two lists it sits in, and the link preview picture this site hosts for
 * it. A section is saved as it is pressed and visitors get it on their next load; a picture is taken by GitHub Actions
 * and arrives with a deploy. The weekly sync only pictures what has none, so a redesign shows here as 之後有更新
 */
export function SitesPanel() {
  const placing = usePlacing()
  const [sending, setSending] = useState<Sending>({ phase: "idle" })
  const { latest, watched, follow } = useLatestRun(latestPictures)
  const busy =
    sending.phase === "sending" ||
    latest === "reading" ||
    (typeof latest === "object" && latest?.state === "running")
  const stale = SITES.filter(
    (s) => isStale(s, TAKEN) && !NEEDS_GPU.includes(s.repo)
  ).length

  const send = async (target: string) => {
    setSending({ phase: "sending" })
    const result = await takePictures(target)
    if (result.ok) {
      follow(result.data.url)
      setSending({ phase: "idle" })
    } else {
      setSending({ phase: "failed", failure: result.failure })
    }
  }

  return (
    <>
      <div className="admin-publish">
        <p className="admin-quiet">
          Works / Practice
          按了就存，訪客重新整理就看到。圖片拍完要部署，約幾分鐘；更新過期的會先重新掃描
          GitHub，拍到的可能比這裡數到的多
        </p>
        <Confirm
          label={`更新過期的（${stale}）`}
          disabled={busy}
          onConfirm={() => void send("stale")}
        />
        <RunStatus
          latest={latest}
          watched={watched}
          say={picturesNote}
          unread="讀不到上次拍圖的狀態"
        />
        {sending.phase === "failed" && <Trouble failure={sending.failure} />}
        {placing.failure && <Trouble failure={placing.failure} />}
      </div>
      <ul className="admin-list">
        {SITES.map((s) => {
          const at = TAKEN[s.repo]
          return (
            <li key={s.repo} className="admin-card admin-site">
              {at === undefined ? (
                <span aria-hidden className="admin-shot" />
              ) : (
                <img
                  src={shotPath(s.repo)}
                  alt=""
                  width={SHOT.width}
                  height={SHOT.height}
                  loading="lazy"
                  className="admin-shot"
                />
              )}
              <div className="admin-site-text">
                <p>{s.title}</p>
                <p className="admin-meta">
                  {at === undefined ? "還沒有圖" : `拍於 ${when(at)}`}
                  {at !== undefined && isStale(s, TAKEN) && " · 之後有更新"}
                </p>
                {NEEDS_GPU.includes(s.repo) && (
                  <p className="admin-meta">
                    要在有 GPU 的電腦拍：<code>pnpm shots {s.repo}</code>
                  </p>
                )}
                <div className="admin-actions">
                  {s.repo !== site.repo && (
                    <div
                      role="group"
                      aria-label={`${s.title} 的分類`}
                      className="admin-actions"
                    >
                      {SECTIONS.map(([section, label]) => (
                        <button
                          key={section}
                          type="button"
                          aria-pressed={placing.of(s.repo) === section}
                          disabled={placing.busy}
                          onClick={() => void placing.move(s.repo, section)}
                          className="admin-small pressable"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                  {!NEEDS_GPU.includes(s.repo) && (
                    <Confirm
                      label={`重拍 ${s.title}`}
                      disabled={busy}
                      onConfirm={() => void send(s.repo)}
                    />
                  )}
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}

/**
 * Where each project sits now, read afresh as the panel opens, and the move to the other list. One call at a time, so
 * an older answer never lands on a newer one; the page behind the panel follows every answer
 */
function usePlacing() {
  const shown = useShowcase()
  const [busy, setBusy] = useState(true)
  const [failure, setFailure] = useState<Failure | null>(null)

  useEffect(() => {
    void placements().then((result) => {
      // A list that could not be read stays closed to changes
      if (result.ok) {
        setPlacements(result.data.placements)
        setBusy(false)
      } else {
        setFailure(result.failure)
      }
    })
  }, [])

  const of = (repo: string): Section =>
    shown.practice.some((p) => p.repo === repo) ? "practice" : "work"

  const move = async (repo: string, section: Section) => {
    if (of(repo) === section) return
    setBusy(true)
    const result = await place(repo, section)
    if (result.ok) setPlacements(result.data.placements)
    setFailure(result.ok ? null : result.failure)
    setBusy(false)
  }

  return { busy, failure, of, move }
}
