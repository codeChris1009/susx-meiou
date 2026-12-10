# meiou admin

The API behind the portfolio's admin mode: a TypeScript Worker behind Cloudflare Access, at
https://meiou-admin.susx.workers.dev. Design and the decisions behind it: [docs/cv-site-design.md](../docs/cv-site-design.md) §7

The admin mode itself is part of the site, in [src/features/admin](../src/features/admin): `?admin` on any page loads it,
and it calls this Worker's routes from the site's origin

## Layout

```
src/
├── worker.ts   # the entry module: wires the app to Access's keys and to Discord, and exports nothing else
├── app.ts      # the routes, CORS, and the headers on every response
├── access.ts   # checks Access's token: signature, issuer, audience, expiry, and Alan's email
├── config.ts   # the settings, checked: while any is missing or malformed, every request gets 503
├── drafts.ts   # drafts of the site's text, held to the published text they replace before D1 keeps them
├── hash.ts     # SHA-256 in hex, for sign-in tokens and the text a draft replaces
├── notify.ts   # the Discord notice each sign-in sends
├── placements.ts  # which of the front page's lists each project sits in
├── store.ts    # the D1 statements: sign-ins, tracking links and visits, contact messages, drafts and their saves, placements
└── workflows.ts  # asks GitHub to run the Publish and the sync workflow, and how their latest runs stand
test/
└── sqlite.ts   # D1 for the tests: an in-memory SQLite with api/migrations applied
```

The Worker bundles the site's message files (src/i18n/messages) when it is built: each draft is checked against the
published text it replaces, by the rules in src/i18n/text.ts that the admin mode shows before saving. CI/CD deploys
it from main with every change, so its copy of the text moves with the site's

The [Publish workflow](../.github/workflows/publish.yml) turns the drafts into a commit on main and deletes them. It
reads and deletes them over Cloudflare's HTTP API, not through this Worker. The admin mode's publish button only
starts it: `POST /api/publish` asks GitHub to run it on main, with a token that can reach no other repository.
`GET /api/publish` says how the latest run stands, so the panel shows a publish in progress (and rests its button) even
after a reload, and one started from the Actions page too, a dry run included

The pictures of the sites (`public/og/`) are taken again the same way: `POST /api/pictures` starts the
[sync workflow](../.github/workflows/sync.yml) with `stale` or one repository's name, using the same token, and
`GET /api/pictures` says how its latest run stands

Which list a project sits in, Works or Practice, is set with `PUT /api/placements` and kept in D1. The site reads it
from meiou-api on every load, so a change shows on a reload with no deploy; where it cannot be read, the page keeps the
split it was built with (`src/features/projects/curation.ts`)

It shares the D1 database `meiou` with meiou-api; the schema and its migrations live in api/migrations and the API
workflow applies them. The first request with each Access token, on any path, records the sign-in in the `logins`
table (the token's SHA-256, never the token) and sends the Discord notice; while D1 cannot record it, the Worker
serves nothing past Access's check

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
   - Preflights: an application whose destination is a Worker has no CORS or cookie settings in the dashboard, and
     Access answers every OPTIONS request with 403, since browsers send no cookie with it. Turn on
     `options_preflight_bypass` through the API instead, so the Worker answers preflights itself (it allows only the
     portfolio's origin). With a token that has Account → Access: Apps and Policies → Edit, read the application with
     `GET /accounts/<account>/access/apps`, then `PUT /accounts/<account>/access/apps/<id>` the same object without
     `id`, `aud`, `created_at`, `updated_at` and `cors_headers`, and with `"options_preflight_bypass": true` (PUT
     replaces the whole application). Delete the token afterwards. Check:
     `curl -si -X OPTIONS -H 'Origin: https://susx-meiou.susx.workers.dev' -H 'Access-Control-Request-Method: GET' https://meiou-admin.susx.workers.dev/api/session`
     answers 204 with `access-control-allow-origin`, and a GET without a session still gets Access's 302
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

5. **The publish button.** On GitHub: Settings → Developer settings → Personal access tokens → Fine-grained tokens →
   Generate new token, with Repository access → Only select repositories → this repository, and Repository permissions
   → Actions → Read and write (GitHub adds Metadata: read by itself), nothing else. Then run this in a terminal and
   paste the token at its prompt, so it reaches Cloudflare and nowhere else:

   ```bash
   pnpm exec wrangler secret put PUBLISH_GITHUB_TOKEN --config admin/wrangler.jsonc
   ```

   Until then, and once the token expires, only publishing fails (503 without it, 502 when GitHub refuses it); the
   drafts stay, and Actions → Publish → Run workflow publishes them all the same. `PUBLISH_REPOSITORY` in
   wrangler.jsonc names the repository. Actions: write also cancels, reruns and disables workflows, but changes no code

## Local

`pnpm exec wrangler dev --config admin/wrangler.jsonc` with the four secrets of step 3 in `admin/.dev.vars`
(gitignored).
No Access stands in front of localhost, so every call without a real token gets 401: that is the check working.
