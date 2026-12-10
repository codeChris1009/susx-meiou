import { useState } from "react"

import { featured, practice } from "@/content"
import taken from "@/data/shots.json"
import { SHOT, shotPath } from "@/lib/assets"
import { isStale, NEEDS_GPU, type Pictured, type Taken } from "@/lib/pictures"
import { site } from "@/site"

import { latestPictures, takePictures } from "./api"
import { picturesNote, when } from "./format"
import { Confirm, RunStatus, type Sending, Trouble } from "./parts"
import { useLatestRun } from "./use-latest-run"

/** Every live site and this one, as of the deploy that served the page */
const SITES: readonly (Pictured & { title: string })[] = [
  ...[...featured, ...practice].map(({ repo, title, pushedAt }) => ({
    repo,
    title,
    pushedAt,
  })),
  { repo: site.repo, title: "本站（作品集）" },
]
const TAKEN: Taken = taken

/**
 * The link preview pictures this site hosts for every live one, and the buttons that take them again. The weekly sync
 * only pictures what has none, so a redesign shows here as 之後有更新 until one of these is pressed
 */
export function PicturesPanel() {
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
          拍完會自動部署，約幾分鐘後生效。更新過期的會先重新掃描
          GitHub，所以拍到的可能比這裡數到的多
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
                {NEEDS_GPU.includes(s.repo) ? (
                  <p className="admin-meta">
                    要在有 GPU 的電腦拍：<code>pnpm shots {s.repo}</code>
                  </p>
                ) : (
                  <Confirm
                    label={`重拍 ${s.title}`}
                    disabled={busy}
                    onConfirm={() => void send(s.repo)}
                  />
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}
