import type { SyncedProject } from "@/features/projects/types"
import { isWebUrl } from "@/lib/url"

/**
 * The gallery's hang: nine pieces, in ring order. Images are hand-picked frames (src/assets/gallery, 1200×800 WebP),
 * not the weekly screenshots: a gallery shows each work at its best moment, which is rarely its first screen.
 *
 * Links come from the synced project list, so a site that moves or goes offline is followed (or unlinked) by the
 * weekly sync rather than by editing this file. `repo: null` is a piece with no public site: it opens in the viewer (piece-viewer.tsx), never as a link.
 */
export interface GallerySpec {
  /** Image file name in src/assets/gallery, without extension */
  id: string
  repo: string | null
  /** The signature above the piece, set in the script face, so Latin only */
  title: string
  /** The project's English name, set small beneath the piece. No punctuation */
  name: string
}

export interface GalleryPiece extends GallerySpec {
  /** One line describing it, beneath the name, in the page's language (piece.<id> in src/i18n/messages). No punctuation */
  caption: string
  image: string
  href: string | null
  /** Its launch film (src/assets/promo/<id>.mp4, made in promo/), played over the piece while the mouse rests on it */
  film: string | null
}

export const HANG: readonly GallerySpec[] = [
  {
    id: "anthology",
    repo: null,
    title: "Anthology",
    name: "Anthology World Atlas",
  },
  {
    id: "gym-leaders",
    repo: "pokemon-gym-leaders",
    title: "Gym Leaders",
    name: "Pokémon Gym Leaders",
  },
  {
    id: "fovea",
    repo: "fovea",
    title: "Fovea",
    name: "Fovea Reading Room",
  },
  {
    id: "ash",
    repo: "pokemon-ash",
    title: "I Choose You",
    name: "Pokémon Ash",
  },
  {
    id: "heroines",
    repo: "pokemon-girl-friends",
    title: "Heroines",
    name: "Pokémon Heroines",
  },
  {
    id: "yi-64",
    repo: "yi-64",
    title: "YI 64",
    name: "The Machine Reads the Changes",
  },
  {
    id: "rivals",
    repo: "pokemon-rivals",
    title: "Rivals",
    name: "Pokémon Rivals",
  },
  {
    id: "villain-orgs",
    repo: "pokemon-anti-org",
    title: "Villains",
    name: "Pokémon Anti Org",
  },
  {
    id: "art-gallery",
    repo: "demo-3js-Gallery0",
    title: "Art Gallery",
    name: "Three js 3D Art Gallery",
  },
]

/** Joins the hang with images and live links; a piece without an image is left out rather than hung as a blank */
export function buildGallery(
  hang: readonly GallerySpec[],
  projects: readonly SyncedProject[],
  /** Image URLs by id (file name), see byFileStem */
  images: Readonly<Record<string, string>>,
  /** Film URLs by id, the same way */
  films: Readonly<Record<string, string>> = {}
): Omit<GalleryPiece, "caption">[] {
  const live = new Map(
    projects
      .filter((p) => p.online && isWebUrl(p.url))
      .map((p) => [p.repo, p.url])
  )
  return hang.flatMap((spec) => {
    const image = images[spec.id]
    if (!image) return []
    return [
      {
        ...spec,
        image,
        href: (spec.repo && live.get(spec.repo)) || null,
        film: films[spec.id] ?? null,
      },
    ]
  })
}
