import { LanguageHint } from "@/components/language-hint"
import { SectionHeading } from "@/components/section-heading"
import { SiteFooter } from "@/components/site-footer"
import { SiteHeader } from "@/components/site-header"
import { gallery } from "@/content"
import { GallerySection } from "@/features/gallery/gallery-section"
import { useI18n } from "@/i18n/i18n"
import { Hero } from "@/features/hero/hero"
import { ProjectCollection } from "@/features/projects/project-collection"
import type { Project } from "@/features/projects/types"
import { useShowcase } from "@/features/projects/use-showcase"
import { useScrollEffects } from "@/hooks/use-scroll-effects"
import { useScrollToAddress } from "@/hooks/use-scroll-to-address"
import { pad } from "@/lib/format"
import { SECTION } from "@/sections"
import { useCallback, useMemo } from "react"

export function App() {
  useScrollEffects(SECTION.hero)
  useScrollToAddress("home")
  const { t, maybe } = useI18n()
  const { featured, practice } = useShowcase()
  // Project text and captions in the page's language; a project the sync has only just found keeps its own description
  const inPageLanguage = useCallback(
    (p: Project) => ({
      ...p,
      description: maybe(`project.${p.repo}`) ?? p.description,
      tech: maybe(`project.${p.repo}.tech`),
    }),
    [maybe]
  )
  const works = useMemo(
    () => featured.map(inPageLanguage),
    [featured, inPageLanguage]
  )
  const studies = useMemo(
    () => practice.map(inPageLanguage),
    [practice, inPageLanguage]
  )
  const pieces = useMemo(
    () => gallery.map((p) => ({ ...p, caption: maybe(`piece.${p.id}`) ?? "" })),
    [maybe]
  )

  return (
    <div className="flex min-h-svh flex-col">
      <SiteHeader />
      <LanguageHint />

      <main className="flex-1">
        <Hero />

        <GallerySection pieces={pieces} numeral="01" />

        <section
          className="container-wide py-28 lg:py-36"
          aria-labelledby={SECTION.works}
        >
          <SectionHeading
            id={SECTION.works}
            index="02"
            title={t("works.title")}
            subtitle={t("works.subtitle")}
            note={t("works.note", { count: pad(works.length) })}
          />
          <ProjectCollection
            id={SECTION.works}
            projects={works}
            noun={t("works.noun")}
            density="feature"
          />
        </section>

        {studies.length > 0 && (
          <section
            className="container-wide pb-28 lg:pb-36"
            aria-labelledby={SECTION.practice}
          >
            <SectionHeading
              id={SECTION.practice}
              index="03"
              title={t("practice.title")}
              subtitle={t("practice.subtitle")}
              note={t("practice.note", { count: pad(studies.length) })}
            />
            <ProjectCollection
              id={SECTION.practice}
              projects={studies}
              noun={t("practice.noun")}
              density="compact"
            />
          </section>
        )}
      </main>

      <SiteFooter />
    </div>
  )
}

export default App
