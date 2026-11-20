# ORDINEX

A personal operating system for your days: habits, evening check-ins, and reminders that adapt to your life instead of the other way around.

- Single-user web app (PWA), one deploy per person
- Runs on Cloudflare Workers + D1, free tier
- Built around the four laws of behaviour change: obvious, attractive, easy, satisfying
- No streaks, points or badges: consistency = (full + minimum) / scheduled days that were not off

> Status: MVP, session S5 of 5. See:
> - [`docs/PANDUAN.md`](docs/PANDUAN.md): full walkthrough for the owner (Indonesian)
> - [`docs/SPEC.md`](docs/SPEC.md): what ORDINEX does
> - [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): tech stack, why each piece, how it connects
> - [`docs/SESSIONS.md`](docs/SESSIONS.md): what each build session did
> - [`docs/DECISIONS.md`](docs/DECISIONS.md): changes to the spec

## Self-hosting

ORDINEX is deployed by each person for themselves. Your copy, your data, your Cloudflare account. Everything below fits in Cloudflare's free plan.

You need:
- A Cloudflare account
- Node.js **22.18 or newer** (the scripts run TypeScript directly) and Git
- An Android phone with Chrome for push notifications (desktop Chrome and Edge work too)

Plan on about 30 minutes. Steps 1–5 are terminal work; steps 6–7 happen in the Cloudflare dashboard.

### 1. Get the code

```sh
git clone <your fork or this repo's URL> ordinex
cd ordinex
npm install
npx wrangler login
```

### 2. Create the database

```sh
npx wrangler d1 create ordinex
```

Copy the `database_id` it prints into `wrangler.jsonc` (`d1_databases[0].database_id`), replacing the one in the repo. Then create the tables:

```sh
npm run db:migrate:remote
```

Run it again whenever a new release adds files to `src/worker/db/migrations/`.

### 3. Deploy once

```sh
npm run deploy
```

Note the URL it prints, e.g. `https://ordinex.<your-subdomain>.workers.dev`. Don't open the app yet. Until step 7 every `/api/*` call answers `401`. That's on purpose: the API fails closed.

### 4. Push keys (VAPID)

```sh
npm run vapid:generate
```

It prints two values and the commands to store them. Set both from the **same** run, plus a contact address that push services can use:

```sh
npx wrangler secret put VAPID_PUBLIC_KEY    # paste the public key line
npx wrangler secret put VAPID_PRIVATE_KEY   # paste the JSON from { to }
npx wrangler secret put VAPID_SUBJECT       # mailto:you@example.com
```

Changing the keys later drops every device subscription, so you'll have to turn notifications on again on each device.

### 5. (Optional) Local development

Copy `.dev.vars.example` to `.dev.vars` and fill it in. `ACCESS_DEV_BYPASS=1` skips the login check, **only** on your machine. `.dev.vars` is git-ignored and never uploaded.

```sh
npm run db:migrate:local
npm run dev
```

### 6. Put a login in front of it (Cloudflare Access)

ORDINEX has no login screen of its own. Cloudflare Access (Zero Trust, free plan) handles it.

1. Dashboard → **Zero Trust**. Choose the Free plan and pick a team name. Your team domain is `<team>.cloudflareaccess.com`.
2. **Access → Applications → Add → Self-hosted**:
   - Domain: your `workers.dev` hostname from step 3 (the whole site).
   - Policy: **Allow**, include **Emails** = your email address. Login method: one-time PIN.
3. Add a **second** self-hosted application for the files Chrome fetches without a login cookie when it installs the app. Without it, installing to the home screen fails:
   - Paths on the same hostname: `manifest.webmanifest`, `icons/*`, `sw.js`.
   - Policy action: **Bypass**, include **Everyone**. These files hold no personal data.
4. Open the first application and copy its **Application Audience (AUD) tag**.

### 7. Let the Worker check the login too

Access is the first wall. The Worker also verifies the signed `Cf-Access-Jwt-Assertion` header on every `/api/*` call, so a mistake in the Access setup can't expose your data.

```sh
npx wrangler secret put ACCESS_TEAM_DOMAIN   # <team>.cloudflareaccess.com
npx wrangler secret put ACCESS_AUD           # the AUD tag from step 6.4
```

Secrets apply right away; no redeploy needed.

### 8. First run

1. On the phone, open your URL in Chrome and log in with the emailed code.
2. Onboarding walks you through name, time zone, identity, 1–5 routines, notifications and installing to the home screen.
3. **Settings → Send test**. A push should arrive within seconds. If notifications are off, **Turn on notifications** first.

From now on the cron trigger in `wrangler.jsonc` runs every 5 minutes and sends your reminders. **Settings → Recent reminders** shows what was sent or skipped.

### Updating

```sh
git pull
npm install
npm run db:migrate:remote   # only if there are new migrations
npm run deploy
```

### Moving data in and out

- **Export:** Settings → **Export as CSV** (all check-ins and reviews).
- **Import from a Notion log:** `npm run import:notion -- <export.csv>` turns a Notion database export (one row per day, one select column per routine) into SQL for `wrangler d1 execute`. Details in [`docs/DECISIONS.md`](docs/DECISIONS.md) (D26).

### Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| Every API call returns `401` | `ACCESS_TEAM_DOMAIN` / `ACCESS_AUD` not set, or the AUD is from the wrong Access application |
| "Add to Home screen" missing or install fails | The Bypass application for `manifest.webmanifest`, `icons/*`, `sw.js` is missing |
| Test push never arrives | VAPID keys come from two different runs, or notifications are blocked for Chrome in Android settings |
| Reminders arrive at the wrong hour | Time zone in Settings. Times are stored in UTC and shown in that zone |
| No reminders at all | Routine has no time, quiet hours cover it, the daily cap was reached, or Off mode is on. See **Recent reminders** |

## Development

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite + local Worker and D1 |
| `npm test` | Vitest in the Workers runtime |
| `npm run typecheck` · `npm run lint` | TypeScript and ESLint |
| `npm run db:generate` | New migration from `src/worker/db/schema.ts` |

## Credits

Designed by T. Tamil Arsen. Built with AI assistance.
