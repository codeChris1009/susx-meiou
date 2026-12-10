/**
 * The page's content, assembled once at build time: synced projects + curation + screenshots → the works and practice
 * sections; the hang + gallery frames + launch films → the gallery. Components import finished data from here and only lay it out.
 */
import data from "@/data/projects.json"
import taken from "@/data/shots.json"
import { HANG, buildGallery } from "@/features/gallery/pieces"
import { curation } from "@/features/projects/curation"
import { type Placements, practiceWith } from "@/features/projects/placement"
import { buildShowcase } from "@/features/projects/showcase"
import type { SyncFile } from "@/features/projects/types"
import { byFileStem, shotPath } from "@/lib/assets"

// Written by scripts/sync.ts against the same SyncFile type; JSON imports widen string unions, hence the assertion
const sync = data as SyncFile

const shots = Object.fromEntries(
  Object.keys(taken).map((repo) => [repo, shotPath(repo)])
)
const frames = byFileStem(
  import.meta.glob<string>("/src/assets/gallery/*.webp", {
    eager: true,
    query: "?url",
    import: "default",
  })
)

/** The works and practice sections, with the choices made since the build laid over curation.ts */
export const showcaseWith = (chosen: Placements) =>
  buildShowcase(
    sync.projects,
    { ...curation, practice: practiceWith(curation.practice, chosen) },
    shots
  )

export const { featured, practice } = showcaseWith({})
const films = byFileStem(
  import.meta.glob<string>("/src/assets/promo/*.mp4", {
    eager: true,
    query: "?url",
    import: "default",
  })
)

export const gallery = buildGallery(HANG, sync.projects, frames, films)

/** When the project list last changed, as YYYY-MM-DD */
export const syncedOn = sync.syncedAt.slice(0, 10)
export const year = syncedOn.slice(0, 4)
export const platforms = new Set([...featured, ...practice].map((p) => p.host))
  .size
