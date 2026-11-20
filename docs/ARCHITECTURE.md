# ORDINEX — Architecture and Tech Choices

What ORDINEX is built from, why each piece was chosen, and how they connect.
The product rules live in [`SPEC.md`](SPEC.md). Changes to the spec live in [`DECISIONS.md`](DECISIONS.md).
The build history per session lives in [`SESSIONS.md`](SESSIONS.md).

Last updated: 2026-11-20 (S1 done on the owner's phone). For a beginner-friendly walkthrough in Indonesian, read [`PANDUAN.md`](PANDUAN.md).

---

## 1. The big picture

```text
Android phone (installed PWA)  /  desktop browser
        │  HTTPS
        ▼
Cloudflare Access ── only the owner's email gets through
        │            (bypass: /manifest.webmanifest, /icons/*, /sw.js)
        ▼
One Cloudflare Worker  "ordinex"
  ├── static files      React app built by Vite (HTML, JS, CSS, icons, sw.js)
  ├── /api/*            Hono API  ── checks the Access JWT first
  └── scheduled()       cron every 5 min (added in S4)
        │
        ▼
Cloudflare D1 (SQLite)            Push services (Google FCM for Android Chrome)
                                  ▲
                                  └── the Worker POSTs encrypted push messages here
```

Everything is **one deploy, one domain, one bill (free tier)**.
There is no separate backend server, no separate database host, and no auth code to write.

### How one request flows

1. The phone opens `https://ordinex.<you>.workers.dev/`.
2. Cloudflare Access checks the login cookie. Not logged in → Access shows its login page.
3. Logged in → Access forwards the request and adds a signed header, `Cf-Access-Jwt-Assertion`.
4. If the path is **not** `/api/*`, Cloudflare serves the static file directly. The Worker code does not run.
   Unknown paths such as `/settings` return `index.html` so React can route them.
5. If the path **is** `/api/*`, the Worker runs:
   `accessMiddleware` verifies the JWT → the Hono route runs → it reads/writes D1 through Drizzle → it returns JSON.

### How a push notification flows

1. In the app, **Enable notifications** asks the browser for permission and creates a *subscription*:
   an `endpoint` URL at the push service plus two keys (`p256dh`, `auth`).
2. The app sends the subscription to `POST /api/push/subscriptions`. It is stored in `push_subscriptions`.
3. To notify, the Worker encrypts the message for that browser (`aes128gcm`), signs a VAPID token,
   and POSTs both to the `endpoint`. Google FCM delivers the message to the phone.
4. The phone wakes the **service worker** (`sw.js`), which shows the notification with **Full / Minimum** buttons.
5. Tapping **Full** makes the service worker call the API (with the login cookie), which writes a row to D1.
   The service worker then shows "Saved: Full", or "Couldn't save — open ORDINEX" if the call failed.

---

## 2. Tech stack and why

### Frontend

| Tech | What it does here | Why this one |
| --- | --- | --- |
| **React 19** | UI components | Widely known; huge ecosystem; the owner learns a mainstream skill. |
| **Vite 8** | Dev server and production build | Fast, simple config, first-class TypeScript. |
| **TypeScript 6 (strict)** | Types for all code | Catches mistakes before running; the API contract is typed end to end. |
| **Tailwind CSS 4** | Styling with utility classes | Styles live next to the markup, easy for the owner to read and change. |
| **TanStack Query** *(S3)* | Server data in the UI | Optimistic updates: a check-in tap feels instant (Atomic Habits law 3, "make it easy"). |
| **Recharts + custom SVG** *(S4)* | Charts; heatmap hand-built | Recharts covers bar/line charts; a heatmap is simpler to draw directly. |
| **Motion** *(S5)* | Animation | Only for reward moments (law 4, "make it satisfying"). |
| **vite-plugin-pwa** (`injectManifest`) | Builds the web app manifest and the service worker | `injectManifest` lets us write our own service worker code for `push` and notification buttons, while the plugin still handles offline caching. |
| **Workbox** (`workbox-precaching`, `workbox-core`) | Offline cache inside the service worker | Used by vite-plugin-pwa; caches the app shell so it opens instantly. |

### Backend

| Tech | What it does here | Why this one |
| --- | --- | --- |
| **Cloudflare Workers** | Runs the API and serves the static app | Free tier, no server to maintain, global, one deploy for everything. |
| **Workers Static Assets** | Serves the built React app | Same Worker, same domain: no CORS, one login cookie. Settings: `run_worker_first: ["/api/*"]`, `not_found_handling: "single-page-application"`. |
| **Hono** | HTTP routing (`app.get`, `app.route`, middleware) | Express-like and tiny; built for Workers. |
| **Zod 4** | Validates request bodies; shared schemas | One schema checks the input on the server and types the client (`src/shared/`). |
| **@hono/zod-validator** | Connects Zod to Hono routes | Invalid input returns 400 automatically. |
| **Cloudflare D1** | SQLite database | Same platform as the Worker, no outbound connections, free tier. |
| **Drizzle ORM + drizzle-kit** | Typed queries and SQL migrations | Lightweight, works natively with D1; migrations are plain SQL files we can read. |
| **Cron Trigger** *(S4)* | Runs the reminder dispatcher every 5 min | One dispatcher with reliable timing; idempotent through `notification_log`. |

### Auth and security

| Tech | What it does here | Why this one |
| --- | --- | --- |
| **Cloudflare Access (Zero Trust)** | Login wall for the whole domain | Zero auth code; only the owner's email is allowed. |
| **jose** | Verifies the Access JWT; signs the VAPID JWT | Standards-based JWT library that runs on WebCrypto, so it works in Workers. |
| **`accessMiddleware`** (`src/worker/access.ts`) | Checks `Cf-Access-Jwt-Assertion` on every `/api/*` call | Defense in depth: even if Access were misconfigured, the API refuses requests without a valid token. It **fails closed**: missing config or a bad token returns 401. |
| **Wrangler secrets / `.dev.vars`** | Holds VAPID keys and Access settings | Secrets never live in the repo. `.dev.vars` is local only and git-ignored. |

### Web Push

| Tech | What it does here | Why this one |
| --- | --- | --- |
| **Own implementation on WebCrypto** (`src/worker/push/`) | Encrypts messages (RFC 8291, `aes128gcm`) and signs VAPID (RFC 8292) | The classic `web-push` package needs Node's crypto and does not run on Workers. The first alternative tried, `@pushforge/builder`, turned out to use the legacy `aesgcm` format. Our own code is about 100 lines and is proven against the official RFC 8291 example. See D3 in `DECISIONS.md`. |

### Testing and tooling

| Tech | What it does here | Why this one |
| --- | --- | --- |
| **Vitest 5** | Test runner | Fast and Jest-like. |
| **@cloudflare/vitest-plugin** | Runs tests inside the real Workers runtime (workerd) with a local D1 | Tests exercise the same runtime as production, so WebCrypto, D1 and Request/Response behave exactly as they do live. (Renamed from `@cloudflare/vitest-pool-workers`.) |
| **@cloudflare/vite-plugin** | Runs the Worker inside `vite dev` / `vite preview` and builds it | One command (`npm run dev`) serves the React app and the API together. |
| **Wrangler 4** | Cloudflare CLI: D1, secrets, deploy | Official tool; installed per project so versions are pinned. |
| **ESLint + typescript-eslint + react-hooks** | Lint | Catches common bugs, including React hook mistakes. |

---

## 3. Repository map

```text
ORDINEX/
├── docs/
│   ├── SPEC.md              the product spec (source of truth)
│   ├── DECISIONS.md         changes to the spec, with reasons
│   ├── ARCHITECTURE.md      this file
│   ├── SESSIONS.md          what each build session did
│   ├── CONCEPTS.md          concept notes for the owner (Indonesian)
│   └── superpowers/plans/   implementation plans per session
├── src/
│   ├── worker/              runs on Cloudflare
│   │   ├── index.ts         createApp(): Hono app, mounts middleware and routes
│   │   ├── env.ts           types for bindings and secrets
│   │   ├── deps.ts          injectable side effects (fetch) for tests
│   │   ├── access.ts        Cloudflare Access JWT check
│   │   ├── routes/          push.ts, spike.ts (S1), more in S2
│   │   ├── push/            encrypt.ts (RFC 8291), vapid.ts (RFC 8292), send.ts
│   │   └── db/              schema.ts, client.ts, migrations/
│   ├── web/                 runs in the browser
│   │   ├── main.tsx, App.tsx
│   │   ├── pages/           Spike.tsx (S1), real screens in S3
│   │   ├── lib/push.ts      subscribe / unsubscribe / resync / test push
│   │   ├── sw.ts            service worker: push + notification buttons
│   │   └── sw-actions.ts    what a notification button tap does (tested)
│   └── shared/              used by both sides: zod schemas, base64url, ulid, VAPID key generator
├── tests/                   Vitest tests (run inside workerd)
├── scripts/                 generate-vapid.ts
├── public/icons/            PWA icons
├── wrangler.jsonc           Worker config: assets, D1 binding
├── vite.config.ts           React, Tailwind, Cloudflare, PWA plugins
└── vitest.config.ts         test config: applies D1 migrations, test bindings
```

---

## 4. Features

Status: ✅ done · 🟡 partly done · ⬜ not started. Session = when it is built.

| # | Feature (SPEC §2.1) | Session | Status | Notes |
| --- | --- | --- | --- | --- |
| — | Push pipeline: subscribe, encrypt, send, notification buttons → D1 | S1 | ✅ | Verified on the owner's Android phone. Open: a Minimum tap was not recorded. |
| — | Login wall + API token check | S1 | ✅ | Access live; bypass for manifest, icons, sw.js. |
| 1 | Configurable routines | S2 API, S3 UI | ⬜ | |
| 2 | Evening check-in (3 steps) | S2 API, S3 UI | ⬜ | |
| 3 | One-tap check-in from app and notification | S2/S3 | 🟡 | The notification-button path is proven in S1 with a temporary table. |
| 4 | Push reminders, caps, quiet hours, bundling, nudge | S4 | ⬜ | |
| 5 | Study plan (weeks, topics) | S2 API, S3 UI | ⬜ | |
| 6 | Stats: heatmap + consistency | S4 | ⬜ | |
| 7 | Off mode | S2 API, S3 UI | ⬜ | |
| 8 | Onboarding | S3 | ⬜ | |
| 9 | CSV export | S4 | ⬜ | |

### API endpoints that exist today

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Liveness check: `{ ok: true }` |
| GET | `/api/push/vapid-public-key` | Public key the browser needs to subscribe |
| POST | `/api/push/subscriptions` | Register or update a device (upsert on `endpoint`) |
| DELETE | `/api/push/subscriptions` | Remove a device |
| POST | `/api/push/test` | Send a test push to every device; deletes devices that answer 404/410 |
| POST / GET | `/api/spike/actions` | **S1 only.** Record / list notification button taps. Replaced by `PUT /api/checkins` in S2. |

### Database tables that exist today

| Table | Purpose |
| --- | --- |
| `push_subscriptions` | One row per device that receives notifications (final shape, SPEC §4.2). |
| `spike_actions` | **S1 only.** Notification button taps. Dropped in S2. |

---

## 5. Rules the code follows

These come from `CLAUDE.md` and `SPEC.md` and apply to every session:

- **Time:** timestamps in UTC; calendar days as local `YYYY-MM-DD` in `settings.timezone`; a day closes at `settings.day_end`. The server never trusts the client's clock for "today".
- **No personal data in code:** name, timezone and routines are rows in D1.
- **No secrets in the repo:** `wrangler secret put` for production, `.dev.vars` for local.
- **No streaks, points or badges.** Consistency = (full + minimum) / scheduled non-off days.
- **Notifications are idempotent** through `notification_log` UNIQUE(date, kind, ref_id).
- **Settings never appear on the Today screen.**
- **Tests first:** every behavior gets a failing test before the code that makes it pass.

---

## 6. Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Local dev: React app + API + local D1 at `http://localhost:5173` |
| `npm test` | Run all tests inside workerd |
| `npm run typecheck` | TypeScript check of all projects (web, service worker, worker, tooling) |
| `npm run lint` | ESLint |
| `npm run build` | Production build into `dist/` |
| `npm run db:generate` | Create a new SQL migration from `schema.ts` |
| `npm run db:migrate:local` / `:remote` | Apply migrations to local / production D1 |
| `npm run vapid:generate` | Print a new VAPID key pair |
| `npm run deploy` | Build and deploy (owner runs this) |
