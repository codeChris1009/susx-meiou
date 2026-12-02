import {
  type KeyboardEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react"

import { graphemes } from "@/components/decode-text/decode"
import { DecodeText } from "@/components/decode-text/decode-text"
import { SectionHeading } from "@/components/section-heading"
import { burst } from "@/components/spark-ring/sparks"
import { useI18n } from "@/i18n/i18n"
import { pad } from "@/lib/format"
import { SECTION } from "@/sections"

import type { FilmPhase } from "./film-player"
import { FilmPreview } from "./film-preview"
import { GalleryPlaque, GallerySignature } from "./gallery-plaque"
import { PieceViewer } from "./piece-viewer"
import type { GalleryPiece } from "./pieces"
import type { GalleryScene } from "./scene"

/** The cursor's word decodes through capitals as it changes */
const CAPITALS = graphemes("ABCDEFGHIJKLMNOPQRSTUVWXYZ")

/** Start fetching three.js this far before the section scrolls into view, so it is ready when it arrives */
const PRELOAD_MARGIN = "800px 0px"

type Mode = "idle" | "loading" | "3d" | "flat"

/** Probes for WebGL 2, then hands the context back: browsers cap live contexts, and a probe should not hold one */
function supportsWebGL() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2")
    gl?.getExtension("WEBGL_lose_context")?.loseContext()
    return !!gl
  } catch {
    return false
  }
}

interface GallerySectionProps {
  pieces: readonly GalleryPiece[]
  /** Section numeral in the page outline, "01" */
  numeral: string
}

/**
 * The gallery room. The three.js scene (scene.ts, its own chunk) does the 3D; this owns everything a reader and a
 * screen reader can reach: the plaque, the controls, the keyboard, and a flat framed picture that stands in while the
 * scene loads and stays if WebGL is unavailable. Turning the ring and pressing the buttons are the same action.
 */
export function GallerySection({ pieces, numeral }: GallerySectionProps) {
  const { t, labels } = useI18n()
  const section = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const cursor = useRef<HTMLDivElement>(null)
  /** The same cursor, as state, for the film's loading ring to render into */
  const [cursorEl, setCursorEl] = useState<HTMLDivElement | null>(null)
  const cursorRef = useCallback((el: HTMLDivElement | null) => {
    cursor.current = el
    setCursorEl(el)
  }, [])
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<GalleryScene | null>(null)
  const [mode, setMode] = useState<Mode>("idle")
  /** The scene once it is up, for the parts that render against it */
  const [live, setLive] = useState<GalleryScene | null>(null)
  /** The piece the mouse rests on, in front, with the ring at rest (3D only) */
  const [present, setPresent] = useState<number | null>(null)
  const [filmPhase, setFilmPhase] = useState<FilmPhase>("idle")
  /** Films that have opened at least once: theirs keep a replay button */
  const [primed, setPrimed] = useState<ReadonlySet<string>>(() => new Set())
  const prime = useCallback(
    (film: string) =>
      setPrimed((s) => (s.has(film) ? s : new Set(s).add(film))),
    []
  )
  /**
   * Films play on their own only for readers who have not asked for less motion. The prerender has no media
   * queries; `still` only matters once the 3D ring is live, which happens in the browser
   */
  const [still] = useState(
    () =>
      typeof window !== "undefined" &&
      matchMedia("(prefers-reduced-motion: reduce)").matches
  )
  const [current, setCurrent] = useState(0)
  /** The piece under the pointer (3D only): the cursor says what a click will do */
  const [hovered, setHovered] = useState<number | null>(null)
  /** The hint retires once the reader has turned the ring once */
  const [touched, setTouched] = useState(false)
  const count = pieces.length
  const piece = pieces[current]

  /** The piece open in the viewer, or null */
  const [viewing, setViewing] = useState<GalleryPiece | null>(null)

  // Every piece opens the same way: View, into the viewer, which links a public one onward (Open)
  const open = useCallback(
    (i: number) => {
      const target = pieces[i]
      if (target) setViewing(target)
    },
    [pieces]
  )

  // Relative to where the ring is heading, not where it is: quick presses add up instead of repeating one step
  const step = useCallback(
    (delta: number) => {
      setTouched(true)
      if (scene.current) scene.current.step(delta)
      else setCurrent((c) => (((c + delta) % count) + count) % count)
    },
    [count]
  )

  // The latest values, for callbacks the scene keeps across renders
  const latest = useRef({ open, current })
  useEffect(() => {
    latest.current = { open, current }
  })

  // Load the scene as the section approaches; fall back to the flat hang if WebGL is missing or anything fails
  useEffect(() => {
    const el = stage.current
    const cv = canvas.current
    if (!el || !cv || !pieces.length) return
    let disposed = false
    let made: GalleryScene | null = null
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        io.disconnect()
        if (!supportsWebGL()) return setMode("flat")
        setMode("loading")
        const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches
        import("./scene")
          .then(async ({ GalleryScene }) => {
            if (disposed) return
            made = new GalleryScene({
              canvas: cv,
              images: pieces.map((p) => p.image),
              callbacks: {
                onFocus: setCurrent,
                onHover: setHovered,
                onPresent: setPresent,
                onOpen: (i) => latest.current.open(i),
              },
              reducedMotion: reduced,
            })
            const box = cv.getBoundingClientRect()
            made.resize(box.width, box.height)
            await made.load()
            if (disposed) return
            made.goTo(latest.current.current)
            scene.current = made
            setLive(made)
            setMode("3d")
          })
          .catch(() => {
            made?.dispose()
            made = null
            if (!disposed) setMode("flat")
          })
      },
      { rootMargin: PRELOAD_MARGIN }
    )
    io.observe(el)
    return () => {
      disposed = true
      io.disconnect()
      made?.dispose()
      scene.current = null
    }
  }, [pieces])

  // Render only while on screen; keep the canvas sized to its box
  useEffect(() => {
    const el = stage.current
    const s = scene.current
    if (!el || !s || mode !== "3d") return
    const io = new IntersectionObserver(([entry]) =>
      s.setActive(!!entry?.isIntersecting)
    )
    const ro = new ResizeObserver(([entry]) => {
      const box = entry?.contentRect
      if (box) s.resize(box.width, box.height)
    })
    io.observe(el)
    ro.observe(el)
    return () => {
      io.disconnect()
      ro.disconnect()
      s.setActive(false)
    }
  }, [mode])

  const go = useCallback(
    (i: number) => {
      setTouched(true)
      if (scene.current) scene.current.goTo(i)
      else setCurrent(((i % count) + count) % count)
    },
    [count]
  )

  // On paper, the header borrows the ink tokens while this dark band is under it (see .site-header in index.css)
  useEffect(() => {
    const el = section.current
    if (!el) return
    const html = document.documentElement
    const io = new IntersectionObserver(
      ([entry]) =>
        html.toggleAttribute("data-header-dark", !!entry?.isIntersecting),
      { rootMargin: "0px 0px -94% 0px" }
    )
    io.observe(el)
    return () => {
      io.disconnect()
      html.removeAttribute("data-header-dark")
    }
  }, [])

  /** The cursor ring follows the pointer through CSSOM writes (no style attributes under the CSP) */
  const follow = (e: PointerEvent<HTMLCanvasElement>) => {
    const c = cursor.current
    if (!c || e.pointerType !== "mouse") return
    c.style.setProperty("--x", `${e.nativeEvent.offsetX}px`)
    c.style.setProperty("--y", `${e.nativeEvent.offsetY}px`)
  }
  // What a click does: Wait while a film loads, then View like any piece (the viewer holds Open)
  const cursorLabel =
    filmPhase === "painting"
      ? t("gallery.cursor.wait")
      : hovered === null
        ? t("gallery.cursor.drag")
        : t("gallery.cursor.view")

  const onKey = (e: KeyboardEvent) => {
    setTouched(true)
    if (e.key === "ArrowRight") step(1)
    else if (e.key === "ArrowLeft") step(-1)
    else if (e.key === "Enter" && e.target === e.currentTarget) open(current)
    else return
    e.preventDefault()
  }

  if (!piece) return null
  const flat = mode !== "3d"

  return (
    <section
      ref={section}
      aria-labelledby={SECTION.gallery}
      className="gallery-room dark relative"
    >
      <div className="container-wide pt-28 lg:pt-36">
        <SectionHeading
          id={SECTION.gallery}
          index={numeral}
          title={t("gallery.title")}
          subtitle={t("gallery.subtitle")}
          note={t("gallery.note", { count: pad(count) })}
          className="mb-0"
        />
      </div>

      <div
        ref={stage}
        role="group"
        aria-roledescription="carousel"
        aria-label={t("gallery.label")}
        tabIndex={0}
        onKeyDown={onKey}
        className="gallery-stage relative mt-6 h-[clamp(38rem,94svh,60rem)]"
      >
        <canvas
          ref={canvas}
          aria-hidden
          data-ready={mode === "3d" || undefined}
          onPointerDown={(e) => {
            setTouched(true)
            cursor.current?.setAttribute("data-pressed", "")
            follow(e)
            // The gallery's click: sparks off the cursor ring as it presses in
            const c = cursor.current
            if (stage.current && c && e.pointerType === "mouse")
              burst(
                stage.current,
                e.nativeEvent.offsetX,
                e.nativeEvent.offsetY,
                c.offsetWidth * 0.35
              )
          }}
          onPointerUp={() => cursor.current?.removeAttribute("data-pressed")}
          onPointerMove={follow}
          onPointerEnter={() => cursor.current?.setAttribute("data-on", "")}
          onPointerLeave={() => {
            cursor.current?.removeAttribute("data-on")
            cursor.current?.removeAttribute("data-pressed")
          }}
          className="gallery-canvas absolute inset-0 size-full touch-pan-y"
        />

        {/* Stand-in while three.js loads, and the whole gallery where WebGL is unavailable */}
        <div
          aria-hidden={!flat}
          data-hidden={!flat || undefined}
          className="gallery-flat pointer-events-none absolute inset-x-0 top-[17%] mx-auto w-[min(84%,48rem)]"
        >
          <div className="rounded-frame bg-metal p-frame shadow-frame">
            <img
              key={piece.id}
              src={piece.image}
              alt=""
              width={1200}
              height={800}
              decoding="async"
              className="gallery-flat-img block aspect-[3/2] w-full rounded-frame-inner bg-background object-cover"
            />
          </div>
          {mode === "loading" && (
            <p
              lang={labels}
              className="metal-shine mt-4 text-center text-label tracking-30 uppercase"
            >
              {t("gallery.hanging")}
            </p>
          )}
        </div>

        <div
          aria-hidden
          className="gallery-vignette pointer-events-none absolute inset-0"
        />

        {live && piece.film && !still && (
          <FilmPreview
            key={piece.id}
            scene={live}
            index={current}
            film={piece.film}
            watching={present === current}
            cursor={cursorEl}
            primed={primed.has(piece.film)}
            onPrimed={prime}
            onPhase={setFilmPhase}
          />
        )}

        <GallerySignature piece={piece} />

        <div
          ref={cursorRef}
          aria-hidden
          data-ready={mode === "3d" || undefined}
          data-film={filmPhase}
          className="gallery-cursor pointer-events-none absolute top-0 left-0"
        >
          <span className="gallery-cursor-label">
            <DecodeText text={cursorLabel} pool={CAPITALS} />
          </span>
        </div>

        <GalleryPlaque
          pieces={pieces}
          current={current}
          touched={touched}
          step={step}
          go={go}
          view={open}
        />
      </div>
      {/* Room for the vitrine to fade back into the page (on paper) below the plaque */}
      <div aria-hidden className="h-16" />
      <PieceViewer piece={viewing} onClose={() => setViewing(null)} />
    </section>
  )
}
