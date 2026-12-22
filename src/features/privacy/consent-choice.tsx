import { Roll, actionVariants } from "@/components/action"
import { askable } from "@/features/tracking/beacon"
import { choose, useConsent, type Consent } from "@/features/tracking/consent"
import { useRecordable } from "@/features/tracking/region"
import { useI18n } from "@/i18n/i18n"

const STATE = {
  yes: "consent.state.yes",
  no: "consent.state.no",
} as const

/**
 * The visitor's answer in the privacy notice, where it can be given or changed. A browser that already says no, Alan's
 * admin tab and a visitor from where nothing is recorded (tracking/region.ts) have nothing to choose here
 */
export function ConsentChoice() {
  const { t, labels } = useI18n()
  const given = useConsent()
  const here = useRecordable(askable)
  if (!askable || !here || given === undefined) return null

  const option = (
    answer: Consent,
    label: "consent.agree" | "consent.refuse"
  ) => (
    <button
      type="button"
      aria-pressed={given === answer}
      onClick={() => choose(answer)}
      className={actionVariants({
        tone: "outline",
        className: "h-9 aria-pressed:shadow-outline-metal",
      })}
    >
      <Roll>{t(label)}</Roll>
    </button>
  )

  return (
    <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3">
      <p role="status" className="text-sm">
        {t(given ? STATE[given] : "consent.state.unset")}
      </p>
      <div className="flex gap-3" lang={labels}>
        {option("no", "consent.refuse")}
        {option("yes", "consent.agree")}
      </div>
    </div>
  )
}
