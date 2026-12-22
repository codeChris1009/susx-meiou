import { Roll, actionVariants } from "@/components/action"
import { useI18n } from "@/i18n/i18n"

import { askable } from "./beacon"
import { choose, useConsent } from "./consent"
import { useRecordable } from "./region"

const answer = actionVariants({ tone: "outline", className: "h-9 flex-1" })

/**
 * Asks a visitor whose visit may be recorded (region.ts) whether it may; the beacon sends nothing until they say yes.
 * It sticks to the foot of the window without covering the end of the page, and refusing is as near as agreeing.
 * `details` is the address of the privacy notice from the page it is on
 */
export function ConsentBanner({ details }: { details: string }) {
  const { t, labels } = useI18n()
  const given = useConsent()
  const here = useRecordable(askable)
  if (!askable || !here || given !== null) return null

  return (
    <aside
      aria-label={t("consent.title")}
      className="pointer-events-none sticky bottom-0 z-(--z-plate) flex justify-end p-4 print:hidden"
    >
      <div className="pointer-events-auto flex w-full flex-col gap-3 rounded-lg bg-popover p-4 text-sm text-popover-foreground shadow-outline sm:max-w-sm">
        <p className="prose-cjk text-pretty">
          {t("consent.text")}{" "}
          <a
            href={details}
            className="whitespace-nowrap underline underline-offset-4"
          >
            {t("consent.details")}
          </a>
        </p>
        <div className="flex gap-3" lang={labels}>
          <button type="button" onClick={() => choose("no")} className={answer}>
            <Roll>{t("consent.refuse")}</Roll>
          </button>
          <button
            type="button"
            onClick={() => choose("yes")}
            className={answer}
          >
            <Roll>{t("consent.agree")}</Roll>
          </button>
        </div>
      </div>
    </aside>
  )
}
