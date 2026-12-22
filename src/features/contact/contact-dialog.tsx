import { Mail, X } from "lucide-react"
import { type FormEvent, useRef, useState } from "react"

import { Roll, actionVariants } from "@/components/action"
import { useMagnetic } from "@/hooks/use-magnetic"
import { type MessageKey, useI18n } from "@/i18n/i18n"
import { pathOf } from "@/i18n/locales"
import { MESSAGE_RETENTION_DAYS } from "@/features/privacy/notice"
import { SECTION, href } from "@/sections"
import { site } from "@/site"

import { type Draft, type Outcome, send } from "./contact"
import {
  ACTION,
  type Turnstile,
  type WidgetOptions,
  loadTurnstile,
  siteKey,
} from "./turnstile"

/**
 * - `editing`: the form, nothing to report
 * - `waiting`: sent before Turnstile issued a token
 * - `sending`: on its way
 * - `unavailable`: Turnstile's script did not load
 * - the rest: what the API answered (contact.ts)
 */
type Phase = "editing" | "waiting" | "sending" | "unavailable" | Outcome

/** The line under the form for each phase that has something to say */
function notice(phase: Phase): MessageKey | null {
  switch (phase) {
    case "editing":
    case "sending":
    case "sent":
      return null
    case "waiting":
      return "contact.waiting"
    case "unavailable":
      return "contact.unavailable"
    case "refused":
      return "contact.refused"
    case "invalid":
      return "contact.invalid"
    case "failed":
      return "contact.failed"
  }
}

const field = (data: FormData, name: keyof Draft) =>
  String(data.get(name) ?? "").trim()

/** The theme the page shows now, which the widget is drawn to match */
const pageTheme = (): WidgetOptions["theme"] =>
  document.documentElement.classList.contains("dark") ? "dark" : "light"

/**
 * The hero's Contact action and the form it opens (docs/cv-site-design.md §7): a native modal dialog, prerendered
 * closed. Turnstile loads and renders the first time it opens; each token is good once, so the widget is reset after
 * every send, and a message the API kept leaves a thank-you in place of the form until the dialog closes.
 */
export function ContactAction() {
  const { t, labels, locale } = useI18n()
  const magnetic = useMagnetic<HTMLButtonElement>()
  const dialog = useRef<HTMLDialogElement>(null)
  const slot = useRef<HTMLDivElement>(null)
  const widget = useRef<{
    turnstile: Turnstile
    id: string
    theme: WidgetOptions["theme"]
  } | null>(null)
  const token = useRef<string | null>(null)
  const [phase, setPhase] = useState<Phase>("editing")
  const [sentTo, setSentTo] = useState("")

  const mountWidget = () => {
    if (widget.current) return
    loadTurnstile().then(
      (turnstile) => {
        if (widget.current || !slot.current) return
        const theme = pageTheme()
        const id = turnstile.render(slot.current, {
          sitekey: siteKey(location.origin),
          action: ACTION,
          theme,
          size: "flexible",
          callback: (issued) => {
            token.current = issued
            setPhase((now) => (now === "waiting" ? "editing" : now))
          },
          "expired-callback": () => {
            token.current = null
          },
        })
        widget.current = { turnstile, id, theme }
      },
      () => setPhase("unavailable")
    )
  }

  const open = () => {
    dialog.current?.showModal()
    // The theme can change only while the form is closed (the page is inert behind it): a widget drawn in the other
    // one is drawn again, and its token, if any, goes with it
    const drawn = widget.current
    if (drawn && drawn.theme !== pageTheme()) {
      drawn.turnstile.remove(drawn.id)
      widget.current = null
      token.current = null
    }
    mountWidget()
  }

  const close = () => dialog.current?.close()

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (phase === "sending") return
    if (!token.current) {
      setPhase(widget.current ? "waiting" : "unavailable")
      return
    }
    const form = event.currentTarget
    const data = new FormData(form)
    const draft: Draft = {
      name: field(data, "name"),
      email: field(data, "email"),
      company: field(data, "company"),
      message: field(data, "message"),
    }
    setPhase("sending")
    const outcome = await send(draft, token.current, locale)
    token.current = null
    if (widget.current) widget.current.turnstile.reset(widget.current.id)
    if (outcome === "sent") {
      setSentTo(draft.email)
      form.reset()
    }
    setPhase(outcome)
  }

  const said = notice(phase)
  const sent = phase === "sent"
  return (
    <>
      <button
        ref={magnetic}
        type="button"
        onClick={open}
        lang={labels}
        aria-haspopup="dialog"
        className={actionVariants({ tone: "outline" })}
      >
        <Mail
          aria-hidden
          className="size-3.5 transition-transform duration-500 ease-(--ease-settle) group-hover/action:-translate-y-0.5"
        />
        <Roll>{t("contact.open")}</Roll>
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="contact-title"
        className="contact-dialog"
        onClose={() => setPhase((now) => (now === "sent" ? "editing" : now))}
        // A click on the backdrop lands on the dialog itself; inside, it lands on the panel
        onClick={(e) => e.target === e.currentTarget && close()}
      >
        <div className="contact-panel">
          <button
            type="button"
            onClick={close}
            aria-label={t("contact.close")}
            className="contact-close pressable"
          >
            <X aria-hidden className="size-4" />
          </button>
          <h2 id="contact-title" className="text-2xl font-medium">
            {t(sent ? "contact.sent.title" : "contact.title", {
              name: site.name,
            })}
          </h2>
          {sent ? (
            <p className="mt-3 text-pretty text-muted-foreground">
              {t("contact.sent.body", { name: site.name, email: sentTo })}
            </p>
          ) : (
            <p className="mt-3 text-pretty text-muted-foreground">
              {t("contact.lede", { name: site.name })}
            </p>
          )}
          <form
            onSubmit={(e) => void submit(e)}
            hidden={sent}
            aria-busy={phase === "sending"}
            className="contact-form"
          >
            <div className="contact-pair">
              <label className="contact-field">
                <span>{t("contact.name")}</span>
                <input
                  name="name"
                  required
                  maxLength={100}
                  autoComplete="name"
                  className="contact-input"
                />
              </label>
              <label className="contact-field">
                <span>{t("contact.email")}</span>
                <input
                  name="email"
                  type="email"
                  required
                  maxLength={254}
                  autoComplete="email"
                  className="contact-input"
                />
              </label>
            </div>
            <label className="contact-field">
              <span>
                {t("contact.company")}{" "}
                <span className="text-muted-foreground">
                  {t("contact.optional")}
                </span>
              </span>
              <input
                name="company"
                maxLength={100}
                autoComplete="organization"
                className="contact-input"
              />
            </label>
            <label className="contact-field">
              <span>{t("contact.message")}</span>
              <textarea
                name="message"
                required
                maxLength={5000}
                rows={6}
                className="contact-input"
              />
            </label>
            <div ref={slot} className="contact-turnstile" />
            <p className="text-sm text-pretty text-muted-foreground">
              {t("contact.note", {
                name: site.name,
                days: MESSAGE_RETENTION_DAYS,
              })}{" "}
              {/* A new tab, so reading it does not lose what is typed */}
              <a
                href={`${pathOf(locale)}${href(SECTION.privacy)}`}
                target="_blank"
                rel="noopener"
                lang={labels}
                className="whitespace-nowrap underline underline-offset-4"
              >
                {t("privacy.open")}
              </a>
            </p>
            <div className="contact-send">
              <p role="status" className="text-sm text-pretty">
                {said && t(said)}
              </p>
              <button
                type="submit"
                disabled={phase === "sending"}
                lang={labels}
                className={actionVariants({ tone: "solid" })}
              >
                <Roll>
                  {t(phase === "sending" ? "contact.sending" : "contact.send")}
                </Roll>
              </button>
            </div>
          </form>
          {sent && (
            <button
              type="button"
              onClick={close}
              lang={labels}
              className={actionVariants({
                tone: "outline",
                className: "mt-6",
              })}
            >
              <Roll>{t("contact.done")}</Roll>
            </button>
          )}
        </div>
      </dialog>
    </>
  )
}
