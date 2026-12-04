import { Link } from "react-router"

import { casePath } from "@/features/cases/case"
import { caseOf } from "@/features/cases/cases"
import { useI18n } from "@/i18n/i18n"
import { cn } from "@/lib/utils"

import type { Entry } from "./collection"

/** A project's case study, when it has one: the table's and the index's link beside the row's own */
export function CaseLink({
  project,
  className,
}: {
  project: Entry
  className?: string
}) {
  const { t, labels, locale } = useI18n()
  const study = caseOf(project.repo)
  if (!study) return null
  return (
    <Link
      to={casePath(locale, study.slug)}
      lang={labels}
      aria-label={t("study.open", { title: project.title })}
      className={cn(
        "pressable inline-flex h-8 items-center rounded-lg px-2 text-xs tracking-18 text-muted-foreground uppercase hover:bg-accent hover:text-foreground",
        className
      )}
    >
      {t("study.label")}
    </Link>
  )
}
