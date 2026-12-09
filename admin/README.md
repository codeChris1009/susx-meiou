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
└── notify.ts   # the Discord notice each login sends
```

`pnpm check` at the repository root lints, type-checks and tests it; CI/CD's Deploy admin job deploys it from main.

## Setup

Once, after the first deploy from main. Until it is done the Worker answers 503 to everything.

1. **GitHub as a login method.** Zero Trust → Integrations → Identity providers → Add new → GitHub, as
   Cloudflare's guide describes: https://developers.cloudflare.com/cloudflare-one/identity/idp-integration/github/
2. **Access in front of the Worker.** Workers & Pages → **meiou-admin** → Settings → Domains & Routes → Cloudflare
   Access. The tab belongs to each Worker: turning it on for the portfolio's Worker, susx-meiou, puts the public site
   behind a login. Choose "A Worker's production and preview URLs"; "preview URLs" alone leaves
   meiou-admin.susx.workers.dev open, so every request reaches the Worker without a token. Then edit the application
   it made (Zero Trust → Access controls → Applications):
   - Policy: Allow, Include → Emails → Alan's email, nothing else
   - Login methods: GitHub only
   - Session duration: 8 hours
   - Copy the Application Audience (AUD) tag of **this** application; each one has its own
   - An application whose destination is a Worker has no CORS or cookie settings in the dashboard, so preflights stop
     at Access; until the admin mode's first call from the portfolio ships, nothing sends one
3. **Secrets.** Workers & Pages → meiou-admin → Settings → Variables and Secrets → Add, type **Secret** for each of
   the four (a plain-text variable is replaced by the next `wrangler deploy`):

   | Name                  | Value                                                                                        |
   | --------------------- | -------------------------------------------------------------------------------------------- |
   | `TEAM_DOMAIN`         | `https://<team>.cloudflareaccess.com`, with `https://` (Zero Trust → Settings → team domain) |
   | `POLICY_AUD`          | the AUD tag from step 2                                                                      |
   | `ADMIN_EMAIL`         | the email in the policy                                                                      |
   | `DISCORD_WEBHOOK_URL` | a Discord webhook, made as [api/README.md](../api/README.md) describes                       |

   They are secrets, not vars in wrangler.jsonc: the repository is public. The values go nowhere else.
   `pnpm exec wrangler secret list --config admin/wrangler.jsonc` must show all four as `secret_text`

4. **Check.** Open https://meiou-admin.susx.workers.dev/login: GitHub signs you in, the portfolio's front page opens
   with `?admin`, and Discord shows 「後台登入 · network · country」. Without a session nothing gets through:
   `curl -si https://meiou-admin.susx.workers.dev/api/session | head -1` shows Access's redirect, never 200

## Local

`pnpm exec wrangler dev --config admin/wrangler.jsonc` with the four settings in `admin/.dev.vars` (gitignored).
No Access stands in front of localhost, so every call without a real token gets 401: that is the check working.
