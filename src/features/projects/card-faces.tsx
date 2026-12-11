import { useState, type ReactNode } from "react"

import { Segmented } from "@/components/segmented"
import { useI18n } from "@/i18n/i18n"
import { cn } from "@/lib/utils"

type Face = "summary" | "technical"

interface CardFacesProps {
  /** The project, for the switch's accessible name */
  title: string
  /** Tools it is built with: proper names, the same in every language */
  stack: readonly string[]
  /** How it is built, in the page's language */
  tech: string
  /** The summary face */
  children: ReactNode
}

/**
 * A large card's text in two faces the reader switches between (docs/cv-site-design.md §2): what the site is, and how
 * it is built. Both are in the page from the start, laid in one grid cell, so the card keeps its height when switched.
 * The choice is not remembered: the privacy notice allows the browser the theme and the consent answer only
 */
export function CardFaces({ title, stack, tech, children }: CardFacesProps) {
  const { t, labels } = useI18n()
  const [face, setFace] = useState<Face>("summary")

  return (
    <>
      {/* Above the card's stretched link, as the case study link is */}
      <div lang={labels} className="relative z-10 self-start">
        <Segmented<Face>
          label={t("projects.faces", { title })}
          value={face}
          options={[
            { value: "summary", label: t("projects.summary") },
            { value: "technical", label: t("projects.technical") },
          ]}
          onChange={setFace}
        />
      </div>
      <div className="grid *:col-start-1 *:row-start-1">
        <div className={cn(face !== "summary" && "invisible")}>{children}</div>
        <div className={cn("space-y-1.5", face !== "technical" && "invisible")}>
          <p className="text-xs font-medium text-foreground">
            {stack.join(" · ")}
          </p>
          <p className="prose-cjk text-sm text-pretty text-muted-foreground">
            {tech}
          </p>
        </div>
      </div>
    </>
  )
}
