/** One translated message as its file stores it; free of imports, so scripts/ can read it too */
export interface Translation {
  text: string
  /** The first 8 hex digits of the SHA-256 of the en-US text it was translated from: stale when the source moves */
  source: string
  status: "machine" | "reviewed"
}
