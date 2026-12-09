/**
 * Text as Cloudflare's edge passes some organizations' names on: its UTF-8 bytes read as Windows-1252, and the bytes
 * Windows-1252 has no character for turned into spaces. Node's decoder knows Windows-1252, which checks the table
 * admin/src/edge.ts writes out
 */
const WINDOWS_1252 = new TextDecoder("windows-1252")

/** The bytes Windows-1252 has no character for; the WHATWG decoder gives them C1 controls, Cloudflare spaces */
const UNDEFINED = new Set([0x81, 0x8d, 0x8f, 0x90, 0x9d])

export function garbled(text: string): string {
  return Array.from(new TextEncoder().encode(text), (byte) =>
    UNDEFINED.has(byte) ? " " : WINDOWS_1252.decode(Uint8Array.of(byte))
  ).join("")
}
