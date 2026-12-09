# meiou admin

The API behind the portfolio's admin mode: a TypeScript Worker behind Cloudflare Access, at
https://meiou-admin.susx.workers.dev. Design and the decisions behind it: [docs/cv-site-design.md](../docs/cv-site-design.md) §7

## Layout

```
src/
├── worker.ts   # the entry module: wires the app to Access's keys and to Discord, and exports nothing else
├── app.ts      # the routes, CORS, and the headers on every response
├── access.ts   # checks Access's token: signature, issuer, audience, expiry, and Alan's email
├── config.ts   # the settings, checked: while any is missing or malformed, every request gets 503
├── notify.ts   # the Discord notice each sign-in sends
└── store.ts    # the D1 statements: sign-ins, tracking links and visits, contact messages
test/
└── sqlite.ts   # D1 for the tests: an in-memory SQLite with api/migrations applied
```

It shares the D1 database `meiou` with meiou-api; the schema and its migrations live in api/migrations and the API
workflow applies them. The first request with each Access token, on any path, records the sign-in in the `logins`
table (the token's SHA-256, never the token) and sends the Discord notice; while D1 cannot record it, the Worker
serves nothing past Access's check

`pnpm check` at the repository root lints, type-checks and tests it; CI/CD's Deploy admin job deploys it from main.

## Setup

Once, after the first deploy from main. Until it is done the Worker answers 503 to everything.

1. **GitHub as a login method.** Zero Trust → Settings → Authentication → Login methods → Add new → GitHub, as
   Cloudflare's guide describes: https://developers.cloudflare.com/cloudflare-one/identity/idp-integration/github/
2. **Access in front of the Worker.** Workers & Pages → meiou-admin → Settings → Domains & Routes → workers.dev →
   turn on Cloudflare Access. Then edit the application it made (Zero Trust → Access → Applications):
   - Policy: Allow, Include → Emails → Alan's email, nothing else
   - Login methods: GitHub only
   - Session duration: 8 hours
   - Advanced settings → CORS: turn on "Bypass options requests to origin". The Worker answers preflights itself;
     this setting clears Access's own CORS settings, which stay unused
   - Advanced settings → Cookie settings: SameSite **Lax**, HttpOnly **on**. Strict breaks Access's sign-in redirect
     (Cloudflare warns of `ERR_TOO_MANY_REDIRECTS`); Lax still sends the cookie with the portfolio's calls, since
     every Worker under susx.workers.dev is the same site, and keeps it off other sites' requests. No script needs
     the cookie, so HttpOnly costs nothing
   - Copy the Application Audience (AUD) tag
3. **Secrets.** Workers & Pages → meiou-admin → Settings → Variables and Secrets → Add, type Secret, one each:

   | Name                  | Value                                                                       |
   | --------------------- | --------------------------------------------------------------------------- |
   | `TEAM_DOMAIN`         | `https://<team>.cloudflareaccess.com` (Zero Trust → Settings → team domain) |
   | `POLICY_AUD`          | the AUD tag from step 2                                                     |
   | `ADMIN_EMAIL`         | the email in the policy                                                     |
   | `DISCORD_WEBHOOK_URL` | a Discord webhook, made as [api/README.md](../api/README.md) describes      |

   They are secrets, not vars in wrangler.jsonc: the repository is public, and `wrangler deploy` keeps secrets but
   replaces vars. The values go nowhere else

4. **Check.** Open https://meiou-admin.susx.workers.dev/login: GitHub signs you in, the portfolio's front page opens
   with `?admin`, and Discord shows 「後台登入 · network · country」. Without a session nothing gets through:
   `curl -si https://meiou-admin.susx.workers.dev/api/session | head -1` shows Access's redirect, never 200

## Local

`pnpm exec wrangler dev --config admin/wrangler.jsonc` with the four settings in `admin/.dev.vars` (gitignored).
No Access stands in front of localhost, so every call without a real token gets 401: that is the check working.
