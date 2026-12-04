import { describe, expect, it } from "vitest"

import {
  LINE_LIMIT,
  RULE_LIMIT,
  blockedScripts,
  inlineScripts,
  pagePath,
  scriptHash,
  withPageRules,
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

describe("pagePath", () => {
  it("is the address a prerendered page answers at", () => {
    expect(pagePath("index.html")).toBe("/")
    expect(pagePath("zh-TW/index.html")).toBe("/zh-TW/")
    expect(pagePath("zh-TW/work/fovea/index.html")).toBe("/zh-TW/work/fovea/")
  })

  it("is none for HTML served at any address", () => {
    expect(pagePath("404.html")).toBeNull()
    expect(pagePath("__spa-fallback.html")).toBeNull()
  })
})

describe("withPageRules", () => {
  const headers = `# comment\n/*\n${POLICY}\n  X-Frame-Options: DENY\n`

  it("gives each page a rule that replaces the policy with one allowing only its own scripts, and lets the root page's scripts pass the policy Cloudflare keeps beside it", () => {
    expect(
      withPageRules(
        headers,
        ["'sha256-404'"],
        [
          { path: "/zh-TW/", hashes: ["'sha256-z'"] },
          { path: "/", hashes: ["'sha256-b'", "'sha256-a'"] },
        ]
      )
    ).toBe(`# comment
/*
  Content-Security-Policy: default-src 'self'; script-src 'self' 'sha256-404' 'sha256-a' 'sha256-b'; style-src 'self'
  X-Frame-Options: DENY

/
  ! Content-Security-Policy
  Content-Security-Policy: default-src 'self'; script-src 'self' 'sha256-a' 'sha256-b'; style-src 'self'

/zh-TW/
  ! Content-Security-Policy
  Content-Security-Policy: default-src 'self'; script-src 'self' 'sha256-z'; style-src 'self'
`)
  })

  it("refuses more rules than Cloudflare allows", () => {
    const pages = Array.from({ length: RULE_LIMIT }, (_, i) => ({
      path: `/${i}/`,
      hashes: [],
    }))

    expect(() => withPageRules(headers, [], pages)).toThrow(
      /101 rules, over Cloudflare's 100/
    )
  })
})

describe("blockedScripts", () => {
  const html = "<script>a</script><script>b</script>"
  const a = scriptHash("a")
  const b = scriptHash("b")

  it("is none when every policy allows every inline script", () => {
    expect(
      blockedScripts(
        html,
        `script-src 'self' ${a} ${b}, default-src 'self'; script-src ${b} ${a}`
      )
    ).toEqual([])
  })

  it("names a script one of several policies blocks", () => {
    expect(
      blockedScripts(
        html,
        `script-src 'self' ${a} ${b}, script-src 'self' ${a} 'sha256-other'`
      )
    ).toEqual([b])
  })
})
