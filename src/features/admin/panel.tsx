import { type ReactNode, useEffect, useId, useRef } from "react"
import { X } from "lucide-react"

/**
 * One of the admin mode's panels: a native modal dialog (focus held inside, Escape closes, the page behind inert),
 * styled as the contact form's. Its content mounts each time it opens, so every opening reads fresh data.
 */
export function Panel({
  title,
  open,
  onClose,
  children,
}: {
  title: string
  open: boolean
  onClose: () => void
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()

  useEffect(() => {
    const el = dialog.current
    if (!el) return
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  }, [open])

  return (
    <dialog
      ref={dialog}
      lang="zh-TW"
      aria-labelledby={heading}
      className="admin-dialog"
      onClose={onClose}
      // A click on the backdrop lands on the dialog itself; inside, it lands on the panel
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="admin-panel">
        <div className="admin-head">
          <h2 id={heading}>{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉"
            className="admin-icon pressable"
          >
            <X aria-hidden className="size-4" />
          </button>
        </div>
        {open && children}
      </div>
    </dialog>
  )
}
