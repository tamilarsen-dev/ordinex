# ORDINEX — Build Sessions

What each session set out to do, what was actually done, what was decided, and what is left.
The plan comes from SPEC §11. Detailed plans live in `docs/superpowers/plans/`.

| Session | Goal | Status |
| --- | --- | --- |
| S0 · Spec | Write and approve the MVP spec | ✅ Done |
| S1 · Push spike | Prove the riskiest part first | ✅ Done on the owner's phone |
| S2 · Data + API | Full schema, all endpoints, date rules | ✅ Done, deployed and checked on the owner's phone |
| **S3 · Core UI** | Onboarding, Today, Evening check-in, Routines, Settings | 🟡 Code done, waiting for the phone check |
| S4 · Scheduler + stats | Reminder dispatcher, heatmap, export, Notion import | ⬜ |
| S5 · Polish | Visual pass, motion, empty states, deploy guide | ⬜ |

---

## S0 · Spec (2026-11-19)

- Wrote `docs/SPEC.md`: product rules, data model, screens, notifications, API, security, build plan.
- Commit: `0286e7d docs: add MVP spec`.

---

## S1 · Push spike (2026-11-20)

**Goal (SPEC §11):** Worker + D1 + Access + PWA + Web Push + one action button.
**Done when:** a test push arrives on the owner's Android phone and the **Full** button writes a row to D1.

**Status:** ✅ done. On 2026-11-20 the owner received the test push on Android and tapping **Full** wrote a row to production D1.
**Resolved:** the "Minimum not recorded" report was a mix-up; the owner confirmed on 2026-11-20 that Minimum worked from the start.

### What was built

| Area | What | Where |
| --- | --- | --- |
| Project setup | Vite + React + TypeScript + Tailwind, one Cloudflare Worker serving the app and `/api/*`, ESLint, strict TypeScript for 4 sub-projects (web, service worker, worker, tooling) | `package.json`, `vite.config.ts`, `wrangler.jsonc`, `tsconfig.*.json` |
| Tests | Vitest running inside the real Workers runtime with a local D1; migrations applied before each test file | `vitest.config.ts`, `tests/` |
| Database | `push_subscriptions` (final shape) and a temporary `spike_actions`; first migration `0000_s1_push_spike.sql`; ULID ids | `src/worker/db/`, `src/shared/ulid.ts` |
| Login check | Verifies the Cloudflare Access JWT on every `/api/*` call; fails closed; local bypass only via `.dev.vars` | `src/worker/access.ts` |
| Web Push | Own `aes128gcm` encryption (RFC 8291) and VAPID signing (RFC 8292) on WebCrypto | `src/worker/push/` |
| Push API | Public key, register/remove device, send test push, auto-delete dead devices (404/410) | `src/worker/routes/push.ts` |
| Action API | Record/list notification button taps (S1 only) | `src/worker/routes/spike.ts` |
| PWA | Manifest, icons, service worker with offline cache, `push` handler, Full/Minimum buttons | `vite.config.ts`, `src/web/sw.ts`, `public/icons/` |
| Button tap logic | Only a 2xx JSON answer counts as "Saved"; an expired login shows "Couldn't save" | `src/web/sw-actions.ts` |
| Spike screen | Enable notifications, Send test, list of recorded taps; re-registers the device on every app open | `src/web/pages/Spike.tsx`, `src/web/lib/push.ts` |
| Tooling | `npm run vapid:generate` prints a key pair | `scripts/generate-vapid.ts` |
| Claude Code safety | Deny list for push/deploy/secret commands and GitHub write tools; local tooling files ignored | `.claude/settings.json`, `.gitignore` |

### Tests (38, all passing)

| File | What it proves |
| --- | --- |
| `health.test.ts` | The Worker answers `/api/health`. |
| `db.test.ts` | One row per push endpoint; ULIDs are valid and sort by time. |
| `access.test.ts` | Missing, wrong-key, wrong-audience, wrong-issuer and expired tokens get 401; a valid token passes; fails closed without config; bypass only with exactly `"1"`; team domain accepted with `https://` or a trailing slash. |
| `encrypt.test.ts` | Encryption matches the RFC 8291 example **byte for byte**; fresh salt and key per message; oversized payloads are rejected. |
| `vapid.test.ts` | The VAPID JWT is ES256, audience = push service origin, 12 h expiry, correct subject and key. |
| `push.test.ts` | Re-subscribing updates one row; invalid bodies get 400; 404/410 delete a device, 500 keeps it; requests carry the right headers. |
| `spike.test.ts` | A Full tap is stored; unknown actions get 400; the list is newest first, max 10. |
| `sw-actions.test.ts` | The service worker reports "Saved" only for 2xx JSON; HTML login page, redirect, 500 and offline all report "Couldn't save". |

### Manual check (local)

With `vite preview` and a local D1, in Chrome (driven by Playwright):
real FCM subscription → **Send test** → "Sent 1" → Chrome decrypted and showed the notification with Full/Minimum →
a Full tap from inside the service worker → "Saved: Full" → the row is in local D1.

### Decisions (details in `DECISIONS.md`)

| # | Decision |
| --- | --- |
| D1 | Notification check-ins use `PUT /api/checkins`; the spec said both POST and PUT. |
| D2 | `notification_log.ref_id` is `NOT NULL DEFAULT ''`, because SQLite NULLs would break the dedupe key. |
| D3 | Web Push is our own code, because `@pushforge/builder` used the legacy `aesgcm` format. |
| D4 | S1 writes taps to a temporary `spike_actions` table, so S1 does not need the day/timezone rules yet. |

Smaller calls made during the build:
- Test package `@cloudflare/vitest-plugin` (the old name is deprecated).
- The bindings type is named `Bindings`, to avoid clashing with the generated global `Env`.
- The app re-registers an existing browser subscription on every open. This fixes a real bug found in the manual check.

### Known small issues (deferred)

- The payload size guard allows up to 4182 bytes; push services only guarantee 4096. Real notifications are about 200 bytes.
- Subscription endpoints are not limited to known push service hosts. Only the owner can call the API, so this is low risk.
- No `pushsubscriptionchange` handler yet.
- `sw.js` is 96 kB because it bundles Zod.
- `npm audit`: 8 moderate findings in build-time tools only (minimatch via workbox-build).

### Deploy steps done (owner)

1. `npx wrangler d1 create ordinex` → put the `database_id` into `wrangler.jsonc`.
2. `npm run vapid:generate` → `npx wrangler secret put` for `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`.
3. `npm run db:migrate:remote` → `npm run deploy`.
4. Cloudflare Access: allow your email; add a bypass for `/manifest.webmanifest`, `/icons/*`, `/sw.js`. Then `wrangler secret put` for `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD`.
5. On the phone: install, Enable notifications, Send test, tap **Full**, then
   `npx wrangler d1 execute ordinex --remote --command "select * from spike_actions"`.
6. `git push -u origin s1-push-spike`.

### Final review (fresh reviewer) — fixed

- `PUT /plan` returned 500 for plans with 15+ weeks (D1 allows 100 bound parameters per statement). Week inserts are now chunked; max 104 weeks.
- Re-saving an evening review now updates or removes the check-ins that review wrote.
- A late notification tap is accepted if the routine was active on that date; the service worker now says "Couldn't save this check-in" instead of blaming the login for a refused check-in.
- A `checkin_time` after midnight (e.g. 00:30) no longer keeps the check-in window open all day.

### Small issues after the review (decided)

- Fixed: 100+ routines on one day (D1 parameter limit), malformed JSON error shape, simultaneous first onboarding.
- Accepted on purpose: D13 (one-day shift at a routine's edges after a timezone change), D14 (CSV cells kept as written).

### Open items

- ~~Minimum tap not recorded~~: resolved, it was a mix-up (owner, 2026-11-20).
- Merge `s1-push-spike` into `main` once the owner is ready.

### Fixes after the first deploy

- `wrangler d1 create` added a duplicate binding; the `DB` binding now points at the real database.
- Preview URLs disabled (hostnames not covered by Access).
- `GET /api/push/vapid-public-key` validates the key and explains a bad secret; `vapid:generate` prints bare values.

### Commits

```text
9025c43 chore: harden Claude Code permissions and ignore local tooling
e80824a docs: resolve spec issues and add S1 plan
af0eaf4 feat: S1 push spike
```

---

## S2 · Data + API (2026-11-20)

**Goal (SPEC §11):** schema, migrations, every endpoint, date rules, tests for timezone edge cases.
**Done when:** `npm test` is green and the endpoints work via curl.

**Status:** ✅ code done. 154 tests passing, typecheck + lint + build clean, `scripts/smoke.sh` passes against `wrangler dev`.
Deployed 2026-11-20. On the phone, a routine test push → Full, then Minimum → one row `2026-11-20 | minimum | notification` in production D1 (last tap wins, as designed).
Plan: `docs/superpowers/plans/2026-11-20-s2-data-api.md`. Branch: `s2-data-api`, merged into `main` after the phone check.

### What was built

| Area | What | Where |
| --- | --- | --- |
| Time rules | Local day with `day_end`, wall clock, date maths, weekday mask, check-in window | `src/shared/time.ts` |
| Schema | All §4.2 tables with CHECK, UNIQUE and FK rules; `spike_actions` dropped | `src/worker/db/schema.ts`, migrations `0001`, `0002` |
| API contract | Zod request schemas shared with the web app | `src/shared/api.ts` |
| Plumbing | Injectable clock (`deps.now`), `requireDay` (409 before onboarding), one error shape, snake_case JSON | `src/worker/deps.ts`, `domain/day.ts`, `validate.ts`, `json.ts` |
| Endpoints | `/me`, `/settings`, `/sessions`, `/routines`, `/plan`, `/today`, `/checkins`, `/reviews/:date`, `/off`, `/stats`, `/export.csv`, `/push/test {routine_id}` | `src/worker/routes/` |
| Derived values | Plan week, minimum text, missed yesterday, off days, consistency, CSV | `src/worker/domain/` |
| Notifications | Push payload carries `checkin {routine_id, date}`; the service worker sends `PUT /api/checkins` | `src/shared/push.ts`, `src/web/sw.ts`, `src/web/sw-actions.ts` |
| Test page | Routine picker for the test push + today's check-ins list (temporary, replaced in S3) | `src/web/pages/Spike.tsx` |
| Smoke check | Curl walk through every endpoint | `scripts/smoke.sh` |

### Tests (154, all passing)

| File | What it proves |
| --- | --- |
| `time.test.ts` | Day boundary at `day_end`, negative/half-hour/+14 zones, both DST switches in Berlin, leap day, weekdays. |
| `schema.test.ts` | One check-in per routine per day; `notification_log` dedupe with `ref_id ''`; CHECK rules; single settings row; FK set-null and cascade. |
| `settings.test.ts` | Onboarding rule (422 without timezone), defaults, validation, `updated_at` handling. |
| `routines.test.ts` | Sessions/routines CRUD, archive instead of delete, auto sort, unknown session → 422. |
| `plan.test.ts` | Current week maths; plan replaced atomically; no orphan weeks. |
| `checkins.test.ts` | Server today; **00:40 counts for the previous day**; Full then Minimum = one row; future date → 422. |
| `off-reviews.test.ts` | Off mode start/stop rules; review upsert; review writes check-ins without overwriting. |
| `today.test.ts` | 409 before onboarding; scheduled routines; check-in window after midnight; missed yesterday; **timezone change**. |
| `stats.test.ts` | Consistency rules (off, today, creation date, archive); 90-day default; review completion. |
| `export.test.ts` | Valid CSV with commas, quotes and newlines. |
| `robustness.test.ts` | 120 routines on one day; malformed JSON → JSON 400; simultaneous first onboarding. |
| `push.test.ts`, `sw-actions.test.ts` | Routine test push payload; service worker sends the right `PUT /api/checkins`. |

### Decisions (details in `DECISIONS.md`)

| # | Decision |
| --- | --- |
| D5 | Settings row created at onboarding; 409 `not_onboarded` before that. |
| D6 | Off day = off period or review mode `off`; check-in `off` excludes one routine-day. |
| D7 | Off periods are inclusive; turning Off mode off makes today normal again. |
| D8 | Consistency counts from creation to archive; today only once done. |
| D9 | Check-in date optional (server today), never in the future. |
| D10 | Stats and export endpoints built in S2. |
| D11 | The evening review writes `review` check-ins for finished sessions, never overwriting. |
| D12 | Test push can target a routine; spike table removed. |

### Final review (fresh reviewer) — fixed

- `PUT /plan` returned 500 for plans with 15+ weeks (D1 allows 100 bound parameters per statement). Week inserts are now chunked; max 104 weeks.
- Re-saving an evening review now updates or removes the check-ins that review wrote.
- A late notification tap is accepted if the routine was active on that date; the service worker now says "Couldn't save this check-in" instead of blaming the login for a refused check-in.
- A `checkin_time` after midnight (e.g. 00:30) no longer keeps the check-in window open all day.

### Known small issues (deferred)

- `/today` and missed-yesterday use `IN (...)` lists; 100+ routines on one day would hit the D1 parameter limit.
- After a timezone change, a routine's first/last day in stats can shift by one.
- A malformed JSON body gets Hono's plain-text 400, not `{ "error": ... }`.
- Two simultaneous first-time `PATCH /settings` calls: the second returns 500.
- CSV export does not guard against spreadsheet formulas in your own text.

### Open items

- The routine test push needs at least one routine; until S3, create it with `POST /api/routines` and reload the test page.
- `wrangler dev` serves the last `npm run build` output; build before using it.
- Local D1 has rows from the smoke check (local only).

### Deploy steps (owner)

1. `npm run db:migrate:remote` (applies `0001` and `0002`; `0002` drops `spike_actions`).
2. `npm run deploy`.
3. Onboard once via the API until S3 ships, for example from the browser console on the app (logged in through Access):
   `await fetch("/api/settings",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({name:"<your name>",timezone:"Asia/Jakarta"})})`
   then create a routine with `POST /api/routines`.
4. On the phone: pick the routine → **Send test** → tap **Full**. Send again → tap **Minimum**.
5. `npx wrangler d1 execute ordinex --remote --command "select date, value, source from checkins"`.

## S3 · Core UI (2026-11-20)

**Goal (SPEC §11):** Onboarding, Today, Evening check-in, Routines, Settings (+ Plan, D15).
**Done when:** the owner completes a full evening check-in on the phone.

**Status:** 🟡 code done, waiting for the owner's phone check. 206 tests passing, typecheck + lint + build clean.
Plan: `docs/superpowers/plans/2026-11-20-s3-core-ui.md`. Branch: `s3-core-ui` (merge into `main` after the phone check).

### What was built

| Area | What | Where |
| --- | --- | --- |
| Foundation | Design tokens (light/dark), Plus Jakarta Sans, router, TanStack Query client, typed API client with one error type | `src/web/index.css`, `main.tsx`, `App.tsx`, `lib/api.ts` |
| Onboarding | Name → time zone → identity → 1–5 routines (templates) → notifications → install hint; creates session "Main" once | `pages/Welcome.tsx` |
| Today | Greeting from the server's time, routine pills (tap = Full, long-press = Minimum/Missed/Off), optimistic save with rollback, check-in button after `checkin_time` | `pages/Today.tsx`, `components/RoutinePill.tsx` |
| Evening check-in | Sessions → Normal/Minimum/Off → tomorrow's target (plan topics as chips) → reward screen; "Edit" starts from the saved review | `pages/Checkin.tsx` |
| Routines | Drag to reorder, full edit form, archive, sessions add/rename/delete | `pages/Routines.tsx`, `RoutineForm.tsx` |
| Plan | Name, start date, weeks (title + topics) | `pages/Plan.tsx` |
| Settings | Profile, times, quiet hours, cap, bundling, theme, devices (on/off, test push, list, remove), Off mode, CSV export | `pages/Settings.tsx` |
| Backend | `/today` adds `time` and `review`; `GET /push/subscriptions`; `GET /off` | `src/worker/routes/` |
| Removed | The S1/S2 test page | `pages/Spike.tsx` |

### Tests (206, all passing)

New in S3: `web-api`, `web-today`, `web-checkin`, `web-reorder`, `web-settings-plan`, `web-routine` (pure UI logic, API payloads checked against the shared Zod schemas, pill text contrast ≥ 4.5:1), plus `/today` `time` and `review`, device list without keys, and `GET /off`.

### Browser check (local, production build, Playwright at 390×844)

Onboarding from an empty database with a real FCM subscription → Today: tap = Full, long-press = Minimum (exactly two `PUT`s) → evening check-in → reward screen → "Edit" reopens it filled in → Settings: save, dark theme, Off mode on/off, test push delivered → Plan save → Routines: edit and reorder saved → offline tap rolls back and says so. Dark mode checked on every screen.

### Decisions (details in `DECISIONS.md`)

| # | Decision |
| --- | --- |
| D15 | A simple Plan screen ships in S3. |
| D16 | Onboarding creates one session "Main" (only if none exists). |
| D17 | Font and colours decided in S3. |
| D18 | `/today` returns the local `time`. |
| D19 | Device list endpoint; the test page is gone. |
| D20 | `GET /off` returns the open Off mode period. |
| D21 | `/today` returns today's saved review. |

### Final review (fresh reviewer) — fixed

- Editing a routine always failed: the form sent server-only fields (`id`, `sort`, timestamps) to a strict schema. The form now sends only editable fields; a test checks it against `routinePatch`.
- Offline taps were paused instead of failing, so the pill showed an unconfirmed Full and the save could be lost. Mutations now run with `networkMode: "always"`: offline fails at once, rolls back and says "You're offline".
- "Edit" on the check-in started blank and saving overwrote the review (D21).
- White text on blue and orange pills was below 4.5:1. The text colour now picks the higher contrast, and the blue and teal swatches are darker.
- Off mode showed a raw ISO date; it now reads "Friday, 20 November".

### Known small issues (deferred)

- Tapping one pill clears another pill's error message.
- Onboarding retry after a partial save tracks routines by list position; removing a chip in between can skip or repeat one.
- Push errors in Settings/Welcome can show raw server text.
- With `theme = dark` on a light-mode device, the app shows light for a moment until `/me` loads.
- Long-press tested with a mouse in Chromium only; the phone check covers Android touch.

### Deploy steps (owner)

No new migrations in S3.

1. `npm run deploy`.
2. On the phone, open the app. You are already onboarded from S2, so it opens on **Today**.
3. **Routines** → check your routines, add a session (e.g. "Main") and put routines in it.
4. **Settings** → **Turn on notifications** if needed → **Send test** with a routine → tap **Full**.
5. After your check-in time: **Today** → **Evening check-in** → finish all steps. That is the S3 "done" check.

## S3b · Database UI

Owner feedback after the S3 deploy: it works, but it felt like a to-do list. Every screen is redone as a database look (D23), and there is a new **Log** page (D22).

**Done when:** the owner opens it on the phone and the Today, Log and Routines tables feel right.

### Deploy steps (owner)

No new migrations.

1. `npm run deploy`.
2. On the phone: **Today**. Tick a routine's box for done; tap the Status cell for minimum, missed or off.
3. **Log**: every day is a row. Tap a past cell to fix it. Switch to **Heatmap** and **90 days**.
4. **Routines**: open a row to edit it as a page.
5. On a laptop: the pages appear in a sidebar on the left.

## S4 · Scheduler + stats

Cron dispatcher (bundling, quiet hours, caps, nudge), heatmap, consistency, CSV export, Notion import script.
**Done when:** one full day runs with real reminders.

### Deploy steps (owner)

No new migrations. The cron trigger (every 5 minutes) is in `wrangler.jsonc` and goes live with the deploy.

1. `npm run deploy`.
2. **Routines**: give each routine a time. **Settings**: check the check-in time, quiet hours, cap and bundle window.
3. Live with it for one day. At night open **Settings → Recent reminders**: each reminder is sent, skipped (quiet/cap) or failed.

### Notion import (owner, once)

1. In Notion open **Log** → `•••` → **Export** → *Markdown & CSV*. Unzip it and take the CSV whose name ends in `_all.csv`.
2. Make sure each routine column in Notion (e.g. `English`) has a routine in the app with the same name (case doesn't matter). If a name differs, use `--map`.
3. `npm run import:notion -- "path/to/Log_all.csv" --map "Olahraga=Workout"`. It prints which columns and days it found, and writes `notion-import.sql` (git-ignored).
4. Test locally: `npx wrangler d1 execute ordinex --local --file notion-import.sql`, then `npm run dev` → **Log**.
5. For real: `npx wrangler d1 execute ordinex --remote --file notion-import.sql`. Running it twice is safe; it never overwrites what you already logged in the app.

## S5 · Polish

Visual pass, motion, empty states, README deploy guide.
**Done when:** the owner uses it 7 days straight.
