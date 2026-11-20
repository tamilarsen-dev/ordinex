# S1 · Push Spike Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prove the riskiest path end to end: one Worker (static SPA + Hono `/api/*`) behind Cloudflare Access, D1 via Drizzle, an installable PWA that receives a Web Push, and a **Full** action button that writes a row to D1 from the service worker.

**Architecture:** One Cloudflare Worker built with `@cloudflare/vite-plugin`: Vite builds the React SPA into static assets, the Worker entry `src/worker/index.ts` exports a Hono app. `assets.run_worker_first = ["/api/*"]`, `not_found_handling = "single-page-application"`. Push is sent with `@pushforge/builder` (zero-dependency, WebCrypto, aes128gcm, lists Workers as supported). If it fails on Workers, fallback per SPEC §11: own VAPID + aes128gcm on WebCrypto behind the same `sendPush` interface.

**Tech Stack:** React + Vite + TS + Tailwind, Hono + Zod, Drizzle + D1, vite-plugin-pwa (`injectManifest`), `@pushforge/builder`, `jose` (Access JWT), Vitest + `@cloudflare/vitest-pool-workers`.

**Spec:** `docs/SPEC.md` §3, §4.2 (`push_subscriptions`), §6.1, §6.3, §8, §9, §10, §11.

## Global Constraints

- Node 24, npm 11, wrangler 4.x (installed locally as a devDependency; scripts call `wrangler` from `node_modules`).
- `compatibility_date` = date of scaffolding (`2026-11-20`).
- Secrets only via `wrangler secret put` / `.dev.vars`: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`. Access config `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` also via secrets (deploy-specific, keeps the repo generic).
- No personal data in code. No streaks/points/badges. UI text, code, comments in English.
- IDs are ULID text; `created_at` / `updated_at` UTC ISO strings.
- `/api/*` fails closed: missing/invalid Access JWT → 401. The only bypass is `ACCESS_DEV_BYPASS="1"`, which lives only in `.dev.vars`.
- Never `git push`, never `wrangler deploy`; commit only when owner asks (plan's commit steps = "propose commit, wait").
- Layout per SPEC §9: `src/worker/{index.ts,routes/,push/,db/}`, `src/web/{pages/,components/,sw.ts}`, `src/shared/`, `tests/`.

## Out of scope for S1 (deliberately)

- Full schema, date/timezone rules, `settings` row → S2. S1 writes action clicks into a throwaway `spike_actions` table (dropped in S2) so no "today" logic is needed yet.
- `scheduled()` cron, bundling, caps, quiet hours → S4.

## Spec issues found while planning (approved, logged as D1/D2 in `docs/DECISIONS.md`)

1. **§6.3 vs §7:** §6.3 says the SW calls `POST /api/checkins`; §7 lists `PUT /checkins` (upsert). Proposal: `PUT` everywhere (idempotent upsert, matches `UNIQUE(date, routine_id)`).
2. **§4.2 `notification_log` UNIQUE(date, kind, ref_id) with nullable `ref_id`:** SQLite treats NULLs as distinct, so `checkin`/`morning`/`nudge` rows would **never** collide → duplicate pushes on retry. Proposal: `ref_id text NOT NULL DEFAULT ''`. (Applies in S2/S4, flagged now.)

## Review Focus

1. Access session cookie expired when the owner taps **Full** → SW fetch gets a redirect/HTML instead of JSON; SW must show a "Couldn't save — open the app" notification, not a false "Saved".
2. Same subscription registered twice (re-subscribe, reinstall) → one row (upsert on `endpoint`), not two pushes.
3. Push service returns 404/410 → subscription deleted; other subscriptions still receive the push.
4. `/api/*` without `Cf-Access-Jwt-Assertion`, or with a token for the wrong `aud`/expired → 401.
5. `/sw.js`, `/manifest.webmanifest`, `/icons/*` must be reachable without login (Access bypass) or PWA install breaks — verified manually in Task 6.

---

### Task 1: Scaffold Worker + SPA + test harness

**Files:**
- Create: `package.json`, `tsconfig.json` (+ `tsconfig.worker.json`, `tsconfig.web.json` as needed), `vite.config.ts`, `wrangler.jsonc`, `eslint.config.js`, `vitest.config.ts`, `index.html`, `src/web/main.tsx`, `src/web/App.tsx`, `src/web/index.css`, `src/worker/index.ts`, `src/worker/env.ts`, `tests/health.test.ts`, `.dev.vars.example`
- Modify: `.gitignore` (add `worker-configuration.d.ts` only if not generated into repo intentionally — keep it committed; ignore `.dev.vars` already)

**Interfaces:**
- Produces: `app: Hono<{ Bindings: Env }>` default-exported from `src/worker/index.ts` as `{ fetch: app.fetch }`; `Env` type in `src/worker/env.ts` with `DB: D1Database`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, `ACCESS_DEV_BYPASS?: string`.
- Scripts: `dev` (vite), `build` (vite build), `deploy` (`npm run build && wrangler deploy`), `test` (vitest run), `typecheck` (tsc -b), `lint` (eslint .), `cf-typegen` (wrangler types).

- [ ] **Step 1:** Install deps: `react react-dom hono zod drizzle-orm jose @pushforge/builder` and dev `vite @vitejs/plugin-react @cloudflare/vite-plugin wrangler typescript tailwindcss @tailwindcss/vite vite-plugin-pwa workbox-precaching vitest @cloudflare/vitest-pool-workers drizzle-kit eslint typescript-eslint @types/react @types/react-dom`. Check current `@cloudflare/vitest-pool-workers` README for the vitest version it pins before installing.
- [ ] **Step 2:** `wrangler.jsonc`: `name: "ordinex"`, `main: "src/worker/index.ts"`, `assets: { not_found_handling: "single-page-application", run_worker_first: ["/api/*"] }`, `d1_databases: [{ binding: "DB", database_name: "ordinex", database_id: "<filled by owner>", migrations_dir: "src/worker/db/migrations" }]`, `observability.enabled: true`.
- [ ] **Step 3: Write failing test** `tests/health.test.ts`: `GET /api/health` via `SELF.fetch` with `ACCESS_DEV_BYPASS=1` binding → status 200, body `{ ok: true }`.
- [ ] **Step 4:** Run `npm test` → FAIL (route missing).
- [ ] **Step 5:** Implement `GET /api/health` in `src/worker/index.ts`; App.tsx renders "ORDINEX — push spike".
- [ ] **Step 6:** Run `npm test && npm run typecheck && npm run lint` → all pass; `npm run dev` serves the SPA at `/` and JSON at `/api/health`.
- [ ] **Step 7:** Propose commit `chore: scaffold worker, spa and test harness`.

### Task 2: D1 + Drizzle schema for the spike

**Files:**
- Create: `src/worker/db/schema.ts`, `src/worker/db/client.ts`, `src/worker/db/migrations/0000_*.sql` (generated), `drizzle.config.ts`, `src/shared/ulid.ts`, `tests/db.test.ts`, `tests/apply-migrations.ts` (setup file)
- Modify: `package.json` (scripts `db:generate`, `db:migrate:local`, `db:migrate:remote`), `vitest.config.ts` (read migrations with `readD1Migrations`, apply in setup with `applyD1Migrations`)

**Interfaces:**
- Produces: `pushSubscriptions` table exactly per SPEC §4.2 (`id`, `endpoint` UNIQUE, `p256dh`, `auth`, `device_label`, `last_ok_at` nullable, `created_at`, `updated_at`); `spikeActions` table (`id`, `action` text `"full" | "minimum"`, `created_at`) — comment marks it "S1 only, dropped in S2"; `getDb(env: Env): DrizzleD1Database<typeof schema>`; `ulid(): string`.

- [ ] **Step 1: Failing test** `tests/db.test.ts`: inserting two `pushSubscriptions` rows with the same `endpoint` throws a UNIQUE error; `ulid()` returns 26 chars matching `/^[0-9A-HJKMNP-TV-Z]{26}$/` and two calls sorted lexicographically keep creation order.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Write schema, `ulid()` (crypto.getRandomValues + timestamp, Crockford base32), `drizzle.config.ts` (dialect `sqlite`, driver `d1-http` not needed — only `generate`), run `npm run db:generate`.
- [ ] **Step 4:** Run `npm test` → PASS; `npm run db:migrate:local` applies cleanly.
- [ ] **Step 5:** Propose commit `feat(db): push_subscriptions and spike_actions schema`.

### Task 3: Cloudflare Access JWT middleware

**Files:**
- Create: `src/worker/access.ts`, `tests/access.test.ts`
- Modify: `src/worker/index.ts` (mount on `/api/*`)

**Interfaces:**
- Produces: `accessMiddleware(opts?: { getKey?: JWTVerifyGetKey }): MiddlewareHandler<{ Bindings: Env }>`. Default key source: `createRemoteJWKSet(new URL(\`https://${env.ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs\`))`, cached at module scope per team domain. Verifies with `jwtVerify(token, key, { issuer: \`https://${ACCESS_TEAM_DOMAIN}\`, audience: ACCESS_AUD })`. Sets `c.set("accessEmail", payload.email)`.

- [ ] **Step 1: Failing tests** (test generates an RS256 key pair with `jose.generateKeyPair` and passes `getKey`):
  - no header → 401 `{ error: "unauthorized" }`
  - token signed by another key → 401
  - token with wrong `aud` → 401; expired token → 401
  - valid token → 200 on `/api/health`
  - `ACCESS_TEAM_DOMAIN` unset and no bypass → 401 (fail closed)
  - `ACCESS_DEV_BYPASS="1"` → 200 without header
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement; read header `Cf-Access-Jwt-Assertion`.
- [ ] **Step 4:** Run `npm test` → PASS (all tests, including Task 1's health test via bypass).
- [ ] **Step 5:** Propose commit `feat(api): verify Cloudflare Access JWT on /api/*`.

### Task 4: Push subscriptions + send test push

**Files:**
- Create: `src/shared/push.ts` (Zod), `src/worker/push/send.ts`, `src/worker/routes/push.ts`, `tests/push.test.ts`
- Modify: `src/worker/index.ts`, `package.json` (script `vapid:generate` → pushforge's key generator CLI; check its README for the exact command)

**Interfaces:**
- Produces:
  - `subscriptionInput = z.object({ endpoint: z.string().url(), keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) }), device_label: z.string().min(1).max(60) })`
  - `pushPayload = z.object({ title: z.string(), body: z.string(), tag: z.string().optional(), actions: z.array(z.object({ action: z.enum(["full","minimum","open"]), title: z.string() })).default([]), url: z.string().default("/") })` — shared with `sw.ts`.
  - `sendPush(sub: { endpoint; p256dh; auth }, payload: PushPayload, env: Env, fetchFn = fetch): Promise<{ ok: boolean; status: number }>` (TTL 3600, urgency `high`).
  - Routes: `GET /api/push/vapid-public-key` → `{ key }`; `POST /api/push/subscriptions` → upsert on `endpoint` (update keys/label/`updated_at`), 201 `{ id }`; `DELETE /api/push/subscriptions` body `{ endpoint }` → 204; `POST /api/push/test` → sends `{ title: "ORDINEX test", body: "Tap Full to write a row to D1.", tag: "spike", actions: [full, minimum] }` to every subscription, returns `{ sent, removed, failed }`.

- [ ] **Step 1: Failing tests** (`fetchFn` stubbed; test VAPID keys generated in the test, not committed):
  - POST same subscription twice → one row, second call updates `device_label`
  - invalid body (`endpoint: "nope"`) → 400
  - `/push/test` with two subs where stub returns 201 for A and 410 for B → `{ sent: 1, removed: 1, failed: 0 }`, B deleted, A `last_ok_at` set
  - stub returns 500 → counted in `failed`, row kept
  - `sendPush` request has `Authorization: vapid t=…, k=…`, `Content-Encoding: aes128gcm`, `TTL` header (asserts the library works inside workerd)
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. If `@pushforge/builder` throws inside workerd: stop, report, switch to the WebCrypto fallback behind the same `sendPush` signature (log in DECISIONS.md).
- [ ] **Step 4:** Run `npm test && npm run typecheck` → PASS.
- [ ] **Step 5:** Propose commit `feat(push): subscriptions and test push`.

### Task 5: Spike action endpoint

**Files:**
- Create: `src/worker/routes/spike.ts`, `tests/spike.test.ts`
- Modify: `src/worker/index.ts`

**Interfaces:**
- Produces: `POST /api/spike/actions` body `{ action: "full" | "minimum" }` → 201 `{ id, created_at }`; `GET /api/spike/actions` → last 10 rows newest first.

- [ ] **Step 1: Failing tests:** POST `{action:"full"}` → 201 and row exists; POST `{action:"maybe"}` → 400; GET returns newest first, max 10.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run `npm test` → PASS.
- [ ] **Step 5:** Propose commit `feat(api): spike action endpoint`.

### Task 6: PWA + service worker + spike screen

**Files:**
- Create: `src/web/sw.ts`, `src/web/pages/Spike.tsx`, `src/web/lib/push.ts`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/icons/maskable-512.png`
- Modify: `vite.config.ts` (VitePWA `strategies: "injectManifest"`, `srcDir: "src/web"`, `filename: "sw.ts"`, `injectRegister: "auto"`, manifest `name: "ORDINEX"`, `short_name: "ORDINEX"`, `display: "standalone"`, `start_url: "/"`, icons above), `src/web/App.tsx`

**Interfaces:**
- Consumes: Task 4 routes and `pushPayload`; Task 5 routes.
- Produces: `subscribeDevice(label: string): Promise<void>` and `unsubscribeDevice(): Promise<void>` in `src/web/lib/push.ts` (`pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })`, key from `/api/push/vapid-public-key`).
- `sw.ts` behaviour:
  - `precacheAndRoute(self.__WB_MANIFEST)`; `skipWaiting` + `clients.claim`.
  - `push` → parse with `pushPayload`, `showNotification(title, { body, tag, actions, data: { url } })`.
  - `notificationclick` with `full`/`minimum` → `fetch("/api/spike/actions", { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body })`; on `res.ok && content-type json` → notification "Saved: Full"; otherwise → notification "Couldn't save — open ORDINEX" (Review Focus 1). Wrap in `event.waitUntil`.
  - no action / `open` → focus an existing client or `clients.openWindow(data.url)`.
- Spike screen: buttons **Enable notifications**, **Send test**, list of last 10 spike actions (refresh button). Plain Tailwind; no visual polish (S5).

- [ ] **Step 1:** Implement config, `sw.ts`, page. (Browser APIs; covered by manual verification, not Vitest.)
- [ ] **Step 2:** `npm run build` succeeds and `dist/client` contains `sw.js` and `manifest.webmanifest`; `npm run typecheck && npm run lint` pass.
- [ ] **Step 3: Manual local check** (`npm run build && npx vite preview` with `.dev.vars` bypass + real VAPID keys) in desktop Chrome: enable → send test → notification shows Full/Minimum → click Full → row appears in list.
- [ ] **Step 4:** Propose commit `feat(web): pwa, service worker and spike screen`.

### Task 7: Owner deploy + verification + docs

**Files:**
- Create: `docs/DECISIONS.md` (spec issues 1–2 once approved, push library choice), `docs/CONCEPTS.md` (S1 note in Indonesian: Worker vs Express server · Web Push subscription/VAPID/push service · SW lifecycle; ends with one question)
- Modify: `.dev.vars.example` (all keys, empty values), `CLAUDE.md` current session line → S2 only after "Done when" is met

- [ ] **Step 1:** Give the owner the command list (they run it): `npx wrangler d1 create ordinex` → paste `database_id`; `npm run vapid:generate`; `npx wrangler secret put` ×6 (VAPID ×3, `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`); `npm run db:migrate:remote`; `npm run deploy`.
- [ ] **Step 2:** Owner sets up Access (Zero Trust → Applications → self-hosted, own email allow) + **Bypass** application for `/manifest.webmanifest`, `/icons/*`, `/sw.js`; copies AUD tag into the secret.
- [ ] **Step 3:** Verify: `curl https://<domain>/api/health` → 302/403 (Access), `curl https://<domain>/sw.js` → 200 JS.
- [ ] **Step 4: Done when (SPEC §11):** on Android Chrome: install PWA, enable notifications, **Send test** → push arrives → tap **Full** → `npx wrangler d1 execute ordinex --remote --command "select * from spike_actions"` shows the row.
- [ ] **Step 5:** Write DECISIONS.md + CONCEPTS.md, update CLAUDE.md, propose commit `docs: s1 decisions and concepts`.
