/**
 * Where Cloudflare's edge places a request: the network's organization and the country, read from the request's `cf`.
 *
 * Cloudflare passes some organizations' names on garbled: UTF-8 read as Windows-1252, with the bytes Windows-1252 has
 * no character for turned into spaces. TWNIC's registrations end in a Chinese address, which arrives as a run of
 * accented Latin letters and symbols. `readable` reads the bytes back, as api/src/meiou/kernel/edge.py does for
 * meiou-api
 */

export interface Edge {
  readonly asOrganization?: string
  readonly country?: string
}

/**
 * The characters Windows-1252 gives the bytes 0x80 to 0x9F, by byte; 0 where it gives none. Every other byte up to
 * 0xFF is its Latin-1 character. Written out because workerd's TextDecoder is not sure to know Windows-1252
 */
const WINDOWS_1252 = [
  0x20ac, 0, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030,
  0x0160, 0x2039, 0x0152, 0, 0x017d, 0, 0, 0x2018, 0x2019, 0x201c, 0x201d,
  0x2022, 0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0, 0x017e,
  0x0178,
]

/** The byte each of those characters stands for */
const SPECIALS = new Map(
  WINDOWS_1252.flatMap((code, index) =>
    code ? [[String.fromCodePoint(code), 0x80 + index] as const] : []
  )
)

/** A whole multi-byte UTF-8 character, its bytes as Latin-1: the sign that Windows-1252 text was UTF-8 to begin with */
const UTF8_SEQUENCE =
  /[\xc2-\xdf][\x80-\xbf]|[\xe0-\xef][\x80-\xbf]{2}|[\xf0-\xf4][\x80-\xbf]{3}/

/** Trimmed off the end of what comes before a garbled part */
const SEPARATORS = /[ ,;:/-]+$/

// ignoreBOM keeps a leading U+FEFF, as Python's utf-8 codec in meiou-api does
const STRICT = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })
const LENIENT = new TextDecoder("utf-8", { ignoreBOM: true })

/** The fields of a request's `cf` the Worker keeps, the organization's name made readable */
export function edgeOf(cf: Edge | undefined): Edge {
  const organization = cf?.asOrganization
  return {
    asOrganization: organization ? readable(organization) : undefined,
    country: cf?.country,
  }
}

/**
 * `name` as its owner wrote it, when the edge passes it on as UTF-8 read as Windows-1252. The bytes are read back as
 * UTF-8. When some were lost (Cloudflare turned them into spaces), the part before the garbling is kept, or, when
 * nothing comes before it, the text with what was lost as U+FFFD. A name that is not garbled, Latin text such as
 * `Société Générale` included, comes back as it is
 */
export function readable(name: string): string {
  const bytes = windows1252Bytes(name)
  if (!bytes || bytes.every((byte) => byte < 0x80)) return name
  try {
    return STRICT.decode(bytes)
  } catch {
    // Not UTF-8 as it stands: either bytes were lost, or the name was never garbled
  }
  if (!UTF8_SEQUENCE.test(String.fromCharCode(...bytes))) return name
  const garbled = Array.from(name).findIndex((char) => char > "\x7f")
  const before = Array.from(name).slice(0, garbled).join("")
  return before.replace(SEPARATORS, "") || LENIENT.decode(bytes)
}

/** The bytes Windows-1252 would have read as `text`, or null if it holds a character Windows-1252 cannot give */
function windows1252Bytes(text: string): Uint8Array<ArrayBuffer> | null {
  const bytes: number[] = []
  for (const char of text) {
    const special = SPECIALS.get(char)
    const code = char.codePointAt(0) ?? 0
    if (special !== undefined) bytes.push(special)
    else if (code < 0x100) bytes.push(code)
    else return null
  }
  return Uint8Array.from(bytes)
}
