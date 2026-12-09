/**
 * Cloudflare Access signs Alan in with GitHub at the edge and hands the Worker a signed token. The Worker checks it
 * again (signature, issuer, audience, expiry, and that the email is Alan's), so a gap in Access's setup, or Access
 * turned off, lets nobody in. Cloudflare's guide does the same check with jose:
 * https://developers.cloudflare.com/cloudflare-one/identity/authorization-cookie/validating-json/
 */
import {
  createRemoteJWKSet,
  errors,
  jwtVerify,
  type JWTVerifyGetKey,
} from "jose"
import type { Config } from "./config"

/** The request header Access puts its token in; the guide advises it over the `CF_Authorization` cookie */
export const ASSERTION = "Cf-Access-Jwt-Assertion"

/** The keys a team signs its tokens with, by team domain */
export type Keys = (team: string) => JWTVerifyGetKey

/** One key set per team for the isolate's life: jose caches the keys and refetches when Access rotates them */
const fetched = new Map<string, JWTVerifyGetKey>()

/** The keys published at the team's certs endpoint */
export const remoteKeys: Keys = (team) => {
  let keys = fetched.get(team)
  if (!keys) {
    keys = createRemoteJWKSet(new URL("/cdn-cgi/access/certs", team))
    fetched.set(team, keys)
  }
  return keys
}

/**
 * Who sent a request: Alan, with the token that proved it, someone without a valid token (`anonymous`, 401), or someone Access let in who is not
 * Alan (`forbidden`, 403). `reason` is for the log and never holds the token or an email
 */
export type Verdict =
  | { readonly kind: "admin"; readonly token: string }
  | { readonly kind: "anonymous" | "forbidden"; readonly reason: string }

export async function authenticate(
  request: Request,
  config: Config,
  keys: Keys
): Promise<Verdict> {
  const token = request.headers.get(ASSERTION)
  if (!token) return { kind: "anonymous", reason: "no Access token" }
  let email: unknown
  try {
    const { payload } = await jwtVerify(token, keys(config.team), {
      issuer: config.team,
      audience: config.audience,
      algorithms: ["RS256"],
      requiredClaims: ["exp", "nbf", "email"],
    })
    email = payload.email
  } catch (error) {
    // jose names what was wrong with the token; anything else, such as the keys not loading, by its error's name
    const reason =
      error instanceof errors.JOSEError
        ? error.code
        : `the check failed (${error instanceof Error ? error.name : typeof error})`
    return { kind: "anonymous", reason }
  }
  return typeof email === "string" && email.toLowerCase() === config.admin
    ? { kind: "admin", token }
    : { kind: "forbidden", reason: "the token is for another email" }
}
