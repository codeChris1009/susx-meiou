import { LayoutGrid, List, RotateCcw, Search, Table2 } from "lucide-react"
import { useMemo, useRef, type Ref, type RefObject } from "react"

import { Roll, actionVariants } from "@/components/action"
import { Segmented, type SegmentOption } from "@/components/segmented"
import { useSlashFocus } from "@/hooks/use-slash-focus"
import { type MessageKey, useI18n } from "@/i18n/i18n"
import { pad } from "@/lib/format"

import {
  defaultPresentation,
  isFiltered,
  type GroupBy,
  type Presentation,
  type View,
} from "./collection"

/** An option whose label is a message, read in the page's language when the toolbar renders */
type Labelled<T extends string> = Omit<SegmentOption<T>, "label"> & {
  label: MessageKey
}

const VIEW_OPTIONS: readonly Labelled<View>[] = [
  { value: "grid", label: "toolbar.grid", icon: LayoutGrid },
  { value: "table", label: "toolbar.table", icon: Table2 },
  { value: "list", label: "toolbar.list", icon: List },
]

const GROUP_OPTIONS: readonly Labelled<GroupBy>[] = [
  { value: "none", label: "toolbar.group.none" },
  { value: "stack", label: "toolbar.group.stack" },
  { value: "host", label: "toolbar.group.host" },
  { value: "year", label: "toolbar.group.year" },
]

/** What each view is for, said once under the switch */
const VIEW_PITCH: Record<View, MessageKey> = {
  grid: "toolbar.hint.grid",
  table: "toolbar.hint.table",
  list: "toolbar.hint.list",
}

const ALL = "all"

interface CollectionToolbarProps {
  ref?: Ref<HTMLDivElement>
  /** The collection this ring controls: "/" focuses this ring's filter while the collection is on screen */
  scope: RefObject<HTMLElement | null>
  /** Prefix for element ids, unique on the page */
  id: string
  /** What is being counted, plural: "works" */
  noun: string
  presentation: Presentation
  onChange: (next: Presentation) => void
  stacks: readonly string[]
  shown: number
  total: number
}

/**
 * The control ring above a collection: the count, a filter field, the stack filter, grouping, the view switch and
 * RESET. Sorting lives in the table's column headers, the one place it can be read and changed at once.
 */
export function CollectionToolbar({
  ref,
  scope,
  id,
  noun,
  presentation: p,
  onChange,
  stacks,
  shown,
  total,
}: CollectionToolbarProps) {
  const set = (patch: Partial<Presentation>) => onChange({ ...p, ...patch })
  const field = useRef<HTMLInputElement>(null)
  useSlashFocus(field, scope, ".collection")
  const { t, labels } = useI18n()
  const viewOptions = useMemo(
    () => VIEW_OPTIONS.map((o) => ({ ...o, label: t(o.label) })),
    [t]
  )
  const groupOptions = useMemo(
    () => GROUP_OPTIONS.map((o) => ({ ...o, label: t(o.label) })),
    [t]
  )
  const stackOptions = useMemo<SegmentOption<string>[]>(
    () => [
      { value: ALL, label: t("toolbar.all") },
      ...stacks.map((s) => ({ value: s, label: s })),
    ],
    [stacks, t]
  )

  return (
    <div ref={ref} lang={labels} className="collection-toolbar">
      <div className="flex flex-wrap items-center gap-2">
        <p
          aria-live="polite"
          className="min-w-24 pl-2 text-label tracking-20 text-muted-foreground uppercase tabular-nums"
        >
          <span className="text-foreground">{pad(shown)}</span> / {pad(total)}{" "}
          {noun}
        </p>

        <label className="collection-search group/search">
          <Search
            aria-hidden
            className="size-3.5 shrink-0 text-muted-foreground transition-[color,scale] duration-300 group-focus-within/search:scale-110 group-focus-within/search:text-foreground group-hover/search:text-foreground"
          />
          <span className="sr-only">{t("toolbar.filter", { noun })}</span>
          <input
            ref={field}
            id={`${id}-filter`}
            aria-keyshortcuts="/"
            type="search"
            value={p.query}
            onChange={(e) => set({ query: e.target.value })}
            placeholder={t("toolbar.placeholder")}
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-eyebrow placeholder:tracking-[0.16em] placeholder:text-muted-foreground/70 placeholder:uppercase"
          />
          {p.query === "" && (
            <kbd aria-hidden className="collection-kbd">
              /
            </kbd>
          )}
        </label>

        <Segmented
          label={t("toolbar.view")}
          value={p.view}
          options={viewOptions}
          onChange={(view) => set({ view })}
          iconsOnlyOnSmall
        />

        <button
          type="button"
          onClick={() => onChange(defaultPresentation(p.view))}
          disabled={!isFiltered(p)}
          className={actionVariants({
            tone: "outline",
            className: "group/reset h-9 px-3.5",
          })}
        >
          <RotateCcw
            aria-hidden
            className="size-3.5 transition-transform duration-500 ease-(--ease-settle) group-hover/reset:-rotate-45 group-active/reset:-rotate-90"
          />
          <Roll>{t("projects.reset")}</Roll>
        </button>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-foreground/8 pt-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="toolbar-label">{t("toolbar.stack")}</span>
          <Segmented
            label={t("toolbar.stack")}
            value={p.stack ?? ALL}
            options={stackOptions}
            onChange={(stack) => set({ stack: stack === ALL ? null : stack })}
            className="max-w-full overflow-x-auto"
          />
        </div>
        <div className="flex items-center gap-2.5">
          <span className="toolbar-label">{t("toolbar.group")}</span>
          <Segmented
            label={t("toolbar.group")}
            value={p.group}
            options={groupOptions}
            onChange={(group) => set({ group })}
          />
        </div>
        <p
          key={p.view}
          className="toolbar-pitch ml-auto hidden pr-2 text-label tracking-20 text-muted-foreground uppercase lg:block"
        >
          {t(VIEW_PITCH[p.view])}
        </p>
      </div>
    </div>
  )
}
