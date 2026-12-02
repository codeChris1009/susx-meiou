import { describe, expect, it } from "vitest"

import {
  LINE_LIMIT,
  inlineScripts,
  scriptHash,
  withScriptHashes,
} from "./csp-hashes.ts"

const POLICY =
  "  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'"

describe("inlineScripts", () => {
  it("takes the exact text of scripts without src, including module and empty ones", () => {
    const html = `<head><script src="/theme-init.js"></script></head><body><script>window.a = 1;</script>
<script type="module">import("/assets/entry.client-x.js");</script><script> </script></body>`

    expect(inlineScripts(html)).toEqual([
      "window.a = 1;",
      'import("/assets/entry.client-x.js");',
      " ",
    ])
  })
})

describe("scriptHash", () => {
  it("is the base64 SHA-256 a policy expects", () => {
    expect(scriptHash("")).toBe(
      "'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU='"
    )
  })
})

describe("withScriptHashes", () => {
  it("adds each hash once, sorted, after the sources already allowed", () => {
    const headers = `/*\n${POLICY}\n  X-Frame-Options: DENY\n`

    expect(
      withScriptHashes(headers, ["'sha256-b'", "'sha256-a'", "'sha256-b'"])
    ).toBe(`/*
  Content-Security-Policy: default-src 'self'; script-src 'self' 'sha256-a' 'sha256-b'; style-src 'self'
  X-Frame-Options: DENY
`)
  })

  it("refuses a file without a policy or a policy without script-src", () => {
    expect(() => withScriptHashes("/*\n  X-Frame-Options: DENY\n", [])).toThrow(
      /no Content-Security-Policy/
    )
    expect(() =>
      withScriptHashes(
        "/*\n  Content-Security-Policy: default-src 'self'\n",
        []
      )
    ).toThrow(/no script-src/)
  })

  it("refuses a line longer than Cloudflare allows", () => {
    const many = Array.from({ length: 40 }, (_, i) => scriptHash(String(i)))

    expect(many.join(" ").length).toBeGreaterThan(LINE_LIMIT)
    expect(() => withScriptHashes(`/*\n${POLICY}\n`, many)).toThrow(
      /over Cloudflare's 2000/
    )
  })
})
