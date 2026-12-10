import "./admin.css"

import { useEffect, useState } from "react"
import {
  ChartNoAxesColumn,
  Images,
  Inbox,
  Link2,
  LogOut,
  type LucideIcon,
  PencilLine,
  Upload,
} from "lucide-react"

import { actionVariants } from "@/components/action"

import { SIGN_OUT, session, signInUrl } from "./api"
import { DashboardPanel } from "./dashboard-panel"
import { DraftsPanel } from "./drafts-panel"
import { EditMode } from "./edit-mode"
import { forget, remember, returning, signedIn, withoutSwitch } from "./flag"
import { explain } from "./format"
import { LinksPanel } from "./links-panel"
import { MessagesPanel } from "./messages-panel"
import { Panel } from "./panel"
import { PicturesPanel } from "./pictures-panel"
import { useDrafts } from "./use-drafts"

type Check =
  | { readonly phase: "checking" }
  | { readonly phase: "out"; readonly note: string | null }
  | { readonly phase: "in" }

/**
 * The admin mode (docs/cv-site-design.md §7, 後台), in a chunk of its own that the root loads only when the address
 * asks for it or this tab is signed in (flag.ts). It asks meiou-admin whether Alan's Access session holds, then shows
 * a sign-in link, or the toolbar and its panels.
 */
export default function AdminMode() {
  const [check, setCheck] = useState<Check>({ phase: "checking" })

  useEffect(() => {
    let live = true
    void session().then((result) => {
      if (!live) return
      if (result.ok) {
        remember()
        // The switch has done its work; an address copied from here should not carry it to someone else
        history.replaceState(history.state, "", withoutSwitch(location.href))
        return setCheck({ phase: "in" })
      }
      // Not signed in is the usual reason, and says nothing; right after signing in, or after an earlier sign-in in
      // this tab, it is worth a word
      const note = returning(location.search)
        ? `登入回來了，但還是確認不了身分：${explain(result.failure)}`
        : signedIn()
          ? "這個分頁的登入已過期"
          : null
      setCheck({ phase: "out", note })
    })
    return () => {
      live = false
    }
  }, [])

  if (check.phase === "checking") return null
  if (check.phase === "out") return <SignIn note={check.note} />
  return <Toolbar />
}

function SignIn({ note }: { note: string | null }) {
  return (
    <aside lang="zh-TW" aria-label="後台" className="admin-bar">
      {note && (
        <p role="status" className="admin-note">
          {note}
        </p>
      )}
      <a
        href={signInUrl(location.href)}
        className={actionVariants({ tone: "solid" })}
      >
        登入後台
      </a>
    </aside>
  )
}

type PanelName = "dashboard" | "links" | "messages" | "pictures" | "drafts"

function Toolbar() {
  const [open, setOpen] = useState<PanelName | null>(null)
  const [editing, setEditing] = useState(false)
  const drafts = useDrafts()
  const close = () => setOpen(null)

  return (
    <>
      <nav lang="zh-TW" aria-label="後台" className="admin-bar">
        <Tool
          label="編輯模式"
          icon={PencilLine}
          pressed={editing}
          onClick={() => setEditing(!editing)}
        />
        <Tool
          label="儀表板"
          icon={ChartNoAxesColumn}
          onClick={() => setOpen("dashboard")}
        />
        <Tool label="追蹤連結" icon={Link2} onClick={() => setOpen("links")} />
        <Tool
          label="聯絡訊息"
          icon={Inbox}
          onClick={() => setOpen("messages")}
        />
        <Tool
          label="網站縮圖"
          icon={Images}
          onClick={() => setOpen("pictures")}
        />
        <Tool
          label={`發布（${drafts.list.length}）`}
          icon={Upload}
          count={drafts.list.length}
          onClick={() => setOpen("drafts")}
        />
        {/* Access ends the session at this address; the mark goes first, so this tab stops asking */}
        <a
          href={SIGN_OUT}
          onClick={() => forget()}
          aria-label="登出"
          title="登出"
          className="admin-icon pressable"
        >
          <LogOut aria-hidden className="size-4" />
        </a>
      </nav>
      <Panel title="儀表板" open={open === "dashboard"} onClose={close}>
        <DashboardPanel />
      </Panel>
      <Panel title="追蹤連結" open={open === "links"} onClose={close}>
        <LinksPanel />
      </Panel>
      <Panel title="聯絡訊息" open={open === "messages"} onClose={close}>
        <MessagesPanel />
      </Panel>
      <Panel title="網站縮圖" open={open === "pictures"} onClose={close}>
        <PicturesPanel />
      </Panel>
      <Panel title="發布" open={open === "drafts"} onClose={close}>
        <DraftsPanel
          drafts={drafts.list}
          failure={drafts.failure}
          onOpen={drafts.refresh}
          onSaved={drafts.replace}
        />
      </Panel>
      {editing && (
        <EditMode
          drafts={drafts.list}
          typing={drafts.typing}
          onTyping={drafts.setTyping}
          onSaved={drafts.replace}
          onClose={() => setEditing(false)}
        />
      )}
    </>
  )
}

function Tool({
  label,
  icon: Icon,
  pressed,
  count = 0,
  onClick,
}: {
  label: string
  icon: LucideIcon
  /** For a switch: whether it is on */
  pressed?: boolean
  /** A number to show on the icon, when there is one */
  count?: number
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      className="admin-icon pressable"
    >
      <Icon aria-hidden className="size-4" />
      {count > 0 && (
        <span aria-hidden className="admin-count">
          {count}
        </span>
      )}
    </button>
  )
}
