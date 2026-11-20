# ORDINEX — MVP Specification

> Status: **Draft v0.1** · 19 Nov 2026 · Owner: T. Tamil Arsen
> Approve this document before any code is written. Changes after approval go into `docs/DECISIONS.md`.

---

## 1. What ORDINEX is

A personal, single-user web app (PWA) for running your days: habits, evening check-ins, reminders, and later daily planning and money.
One deploy serves one person. Anyone else who wants it deploys their own copy from the source.

### 1.1 Design law

**The system adapts to the person's life; the person is never forced to adapt to the system.**

Every feature must pass this test: *if my life changes (sick, busy week, new job, new study plan), can this be changed through Settings, without new code?*

### 1.2 Atomic Habits rules (applied to every feature)

| Law | Question each feature must answer |
| --- | --- |
| 1. Make it obvious | Am I reminded at the right time and place? |
| 2. Make it attractive | Is opening the app pleasant, not a chore? |
| 3. Make it easy | Can it be done in one tap or under 2 minutes? |
| 4. Make it satisfying | Is there an immediate reward? |

Supporting rules:
- **No streaks, no punishment.** Consistency is a ratio over days that were not Off. A missed day never resets anything.
- **Never miss twice.** A missed day triggers a gentler, earlier nudge the next day, with the minimum version highlighted.
- **Tracking is not the goal.** No points, levels, or badges. Only real days count.
- **Configuring is not doing.** Settings live on their own screen, never on Today.

---

## 2. Scope

### 2.1 MVP (this spec)

1. **Configurable routines**: name, identity, full version, minimum version, "after what" cue, time, place, active days, color, session.
2. **Evening check-in** (the core loop): 3 short steps, mostly taps.
3. **One-tap routine check-in** from the app and from the notification.
4. **Push reminders**: per-routine, evening check-in, morning target, never-miss-twice nudge. Caps and quiet hours in Settings.
5. **Study plan**: weeks with titles and topics ("Week 1: terminal, Git, JS core").
6. **Stats**: per-routine heatmap and consistency ratio.
7. **Off mode**: one tap pauses all reminders; those days are excluded from stats.
8. **Onboarding**: name, timezone, first routines, notification permission.
9. **Export**: CSV of all check-ins and reviews.

### 2.2 Not in MVP (later phases)

| Phase | Features |
| --- | --- |
| 2 | Today board (blocks A/B/C, drag), Inbox, read-only Google Calendar events, Seasons, cumulative charts |
| 3 | Finance (transactions, monthly summary, category chart), Goals/Projects, guided weekly review |
| Later | Offline queue, AI-written check-in replies, two-way Calendar sync |

Explicit non-goals: multi-user, teams, sharing, native mobile app, iOS-specific features.

---

## 3. Stack and architecture

```
Android PWA / browser
        │
Cloudflare Access  (only the owner's email gets in)
        │
One Cloudflare Worker  (single deploy, single domain)
  ├── /            static React SPA (Workers static assets)
  ├── /api/*       Hono API
  └── scheduled()  Cron Trigger every 5 min → reminder dispatcher
        │
Cloudflare D1 (SQLite)
```

| Layer | Choice | Why |
| --- | --- | --- |
| Frontend | React + Vite + TypeScript, Tailwind | SPA behind login needs no SSR; Tailwind is readable for the owner |
| Data fetching | TanStack Query | Optimistic updates make check-ins feel instant (Law 3) |
| Charts | Recharts; heatmap as custom SVG | Heatmap is simpler hand-built |
| Motion | Motion (Framer Motion) | Only for reward moments (Law 4) |
| PWA | vite-plugin-pwa, `injectManifest` | Custom service worker code for push and actions |
| API | Hono + Zod | Express-like routing; Zod shared with Detent |
| ORM | Drizzle + drizzle-kit migrations | Lightweight, D1-native |
| DB | D1 | Same platform, no outbound connections |
| Scheduler | Cron Trigger `*/5 * * * *` | One dispatcher, reliable timing |
| Auth | Cloudflare Access | Zero auth code |
| Push | Web Push with VAPID, WebCrypto-based implementation | Free, native on Android |
| Tests | Vitest + `@cloudflare/vitest-pool-workers` | Same test runner as Detent |

---

## 4. Data model

All tables have `id` (text, ULID) and `created_at` / `updated_at` (UTC ISO strings) unless stated.

### 4.1 Time rules (read this first)

- **Timestamps** (`*_at`) are stored in **UTC**.
- **Calendar days** (`date`) are stored as **local date strings** `YYYY-MM-DD` in the owner's timezone (`settings.timezone`).
- A "day" closes at `settings.day_end` (default `03:00`), so a check-in at 00:40 counts for the previous day.
- Cron runs in UTC; every due-time comparison converts to the owner's timezone first.

### 4.2 Tables

```text
settings            (single row, id = 1; created at onboarding, D5)
  name               text       "gameBoy"
  timezone           text       "Asia/Jakarta"
  day_end            text       "03:00"
  identity           text       "I am a backend engineer who writes code every day"
  checkin_time       text       "21:30"
  morning_time       text       "06:30"
  quiet_start        text       "22:30"
  quiet_end          text       "06:00"
  max_push_per_day   int|null   null = unlimited
  bundle_window_min  int        15   reminders within this window merge into one push
  theme              text       "system" | "light" | "dark"

sessions            groups of routines shown in the check-in
  name               text       "Session 1 · Main track"
  sort               int

routines
  name               text       "DSA"
  identity           text       "I solve problems daily"
  full_version       text       "1 medium problem"
  minimum_version    text       "1 easy problem"
  after_what         text       "after closing the shop"
  time               text|null  "21:00"   null = no individual reminder
  place              text       "desk"
  days               text       "1111111"  Mon..Sun
  color              text       "#2F80ED"
  session_id         fk|null
  sort               int
  archived_at        ts|null

plans               a study plan
  name               text       "Backend job prep"
  start_date         date
  active             bool       only one active

plan_weeks
  plan_id            fk
  week_no            int
  title              text       "terminal, Git, JS core"
  topics             json       ["closures","scope","git rebase"]

checkins            one per routine per day
  date               date
  routine_id         fk
  value              text       "full" | "minimum" | "missed" | "off"
  source             text       "app" | "notification" | "review"
  UNIQUE(date, routine_id)

daily_reviews       the evening check-in
  date               date       UNIQUE
  mode               text       "normal" | "minimum" | "off"
  sessions_done      json       [session_id, ...]
  tomorrow_target    text|null
  note               text|null

off_periods         Off mode
  start_date         date
  end_date           date|null  null = until turned off
  reason             text|null

push_subscriptions
  endpoint           text UNIQUE
  p256dh             text
  auth               text
  device_label       text       "Android Chrome"
  last_ok_at         ts|null

notification_log    idempotency + audit
  date               date
  kind               text       "routine" | "checkin" | "morning" | "nudge"
  ref_id             text       routine id when kind = routine, else "" (NOT NULL DEFAULT "")
  sent_at            ts
  status             text       "sent" | "skipped_quiet" | "skipped_cap" | "failed"
  UNIQUE(date, kind, ref_id)
```

### 4.3 Derived values (computed on read, never stored)

| Metric | Definition |
| --- | --- |
| Routine consistency (N days) | `(full + minimum) / (days where routine was scheduled and not off)` |
| Day completed | `daily_reviews` row exists for that date |
| Current plan week | `floor((today - plan.start_date) / 7) + 1` |
| Minimum-day text | join of `minimum_version` of active routines in the session, e.g. "1 commit, 1 easy problem, 10 min English" |
| Missed yesterday | scheduled routine with no `full`/`minimum` checkin yesterday and yesterday not off |

---

## 5. Screens

| Screen | Purpose | Key elements |
| --- | --- | --- |
| **Onboarding** | First run only | Name → timezone → identity sentence → add 1–5 routines (template chips) → enable notifications → install PWA hint |
| **Today** | Default screen | Date title + identity line · properties: plan week, target from last night, done count, check-in · routines table (checkbox = full, Status cell = minimum/missed/off) · "Evening check-in" after `checkin_time` (D23) |
| **Evening check-in** | Core loop, ≤ 1 min | Step 1: which sessions done (chips) · Step 2: Normal / Minimum / Off (minimum text shown) · Step 3: tomorrow target (topic chips from plan week + free text, skippable) · Done screen with summary and reward motion |
| **Log** | Law 4 | Table: one row per day, one column per routine, mode, target, note; footer 7/28-day consistency; past cells editable. Heatmap view (28/90 days). Review completion (D23) |
| **Routines** | Configure | List with drag to reorder, edit form (all fields), archive |
| **Plan** | Configure | Plan start date, weeks with title and topics |
| **Settings** | Configure | Profile, times, quiet hours, caps, bundling, theme, devices (push subscriptions), Off mode, export CSV |

### 5.1 Evening check-in copy (template)

```text
Evening, {name} — check-in for {weekday}, Week {n} ({week_title}).

1. What did you finish today?            [Session 1] [Session 2]
2. Normal day or minimum day?            [Normal] [Minimum: {minimum_text}] [Off]
3. Tomorrow's specific target for Week {n}?   [topic chips] [type…]   (skip)

✓ Check-in for {weekday}, Week {n} saved.
```

### 5.2 Visual direction

- A database look (D23): white pages, sidebar on desktop, bottom bar on phones, large page titles, grey property rows, hairline tables; light and dark themes.
- Colour comes from data: routine colours (dots, heatmap) and soft status tags. The chrome stays neutral.
- One action colour for buttons and links (blue).
- System UI font with tabular numerals in tables.
- Motion only at reward moments.

---

## 6. Notifications

### 6.1 Kinds

| Kind | When | Body example | Actions |
| --- | --- | --- | --- |
| `routine` | `routine.time` on scheduled days | "DSA — after closing the shop. Minimum: 1 easy problem." | **Full** · **Minimum** |
| `checkin` | `settings.checkin_time` if no review yet | "Evening, gameBoy — check-in for Thursday, Week 1" | **Open** |
| `morning` | `settings.morning_time` if yesterday's target exists | "Today's target: close closures & scope" | **Open** |
| `nudge` | 2 h before `checkin_time` if *missed yesterday* | "Yesterday slipped. Today, just the minimum: 1 easy problem." | **Minimum** |

### 6.2 Dispatcher algorithm (runs every 5 minutes)

```text
now_local = now in settings.timezone
if in off_period(today) → stop
candidates = all kinds whose due time ∈ (now_local - 15 min, now_local]   (D24)
             and whose condition holds (e.g. no review yet)
drop candidates already in notification_log(date, kind, ref_id)
if in quiet hours → log skipped_quiet, stop
bundle candidates due within bundle_window_min into one push
if max_push_per_day reached → log skipped_cap, stop
send to every push_subscription; on 404/410 delete the subscription
write notification_log rows (UNIQUE constraint makes retries safe)
```

### 6.3 Notification actions

The service worker handles `notificationclick`:
- `full` / `minimum` → `PUT /api/checkins { routine_id, date, value, source: "notification" }` with credentials, then shows a small confirmation notification.
- `open` → focuses or opens the app at the right screen.

Android Chrome supports notification actions; other platforms fall back to opening the app.

---

## 7. API (all under `/api`, JSON, Zod-validated)

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/me` | settings + onboarding status |
| PATCH | `/settings` | update settings |
| GET/POST | `/routines` | list / create |
| PATCH/DELETE | `/routines/:id` | update / archive |
| GET/POST | `/sessions`, PATCH/DELETE `/sessions/:id` | manage sessions |
| GET/PUT | `/plan` | active plan with weeks |
| GET | `/today` | everything the Today screen needs in one call |
| PUT | `/checkins` | upsert `{date?, routine_id, value, source}`; `date` defaults to today, future dates rejected (D9) |
| PUT | `/reviews/:date` | upsert evening check-in; also writes `review` check-ins for finished sessions (D11) |
| GET | `/stats?days=90` | heatmap + consistency + one row per day for the Log (D22) |
| POST/DELETE | `/off` | start / end Off mode |
| POST/DELETE | `/push/subscriptions` | register / remove device |
| GET | `/push/log` | last 40 reminder decisions (D25) |
| POST | `/push/test` | send a test notification; optional `{ routine_id }` sends a routine push with Full/Minimum (D12) |
| GET | `/export.csv` | full export |

`date` is always the local date string. The server never trusts the client's clock for "today"; it computes it from `settings.timezone` and `day_end`.

---

## 8. Security and configuration

- **Cloudflare Access** protects the whole domain with an allow-list of the owner's email.
  Bypass policy for: `/manifest.webmanifest`, `/icons/*`, `/sw.js` (needed for PWA install).
- **Secrets** via `wrangler secret put`: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`.
  Local dev uses `.dev.vars` (git-ignored).
- **Defense in depth**: the Worker also verifies the `Cf-Access-Jwt-Assertion` header on `/api/*`.
- **No personal data in code.** Name, timezone, routines, plan are all rows in D1.

---

## 9. Repository layout

```text
ORDINEX/
├── docs/
│   ├── SPEC.md            this file
│   ├── DECISIONS.md       changes after approval
│   └── CONCEPTS.md        concept notes written during the build
├── src/
│   ├── worker/            Hono app, cron dispatcher, push, db
│   │   ├── index.ts
│   │   ├── routes/
│   │   ├── cron/
│   │   ├── push/
│   │   └── db/            drizzle schema + migrations
│   ├── web/               React app
│   │   ├── pages/
│   │   ├── components/
│   │   └── sw.ts          service worker
│   └── shared/            zod schemas, date utils
├── tests/
├── wrangler.jsonc
├── package.json
├── README.md
└── LICENSE
```

---

## 10. What the owner does

| When | Task | Time |
| --- | --- | --- |
| Before session 1 | Install Node LTS, Git; `npm i -g wrangler`; create Cloudflare account; `wrangler login` | 20 min |
| Session 1 | Create empty GitHub repo `ordinex`; run commands given; create D1 database; set VAPID secrets; first deploy | 30 min |
| Session 1 | Set up Cloudflare Access (Zero Trust) with own email + bypass rules | 15 min |
| Session 1 | Open on Android, install PWA, allow notifications, press "Send test" | 5 min |
| Every change | `npm run deploy`, `git push` | 2 min |

---

## 11. Build plan

| Session | Goal | Done when |
| --- | --- | --- |
| **S1 · Push spike** | Prove the riskiest part first: Worker + D1 + Access + PWA + Web Push + one action button | A test push arrives on the owner's Android and the **Full** button writes a row to D1 |
| **S2 · Data + API** | Schema, migrations, all endpoints, date rules, tests for timezone edge cases | `npm test` green; endpoints usable via curl |
| **S3 · Core UI** | Onboarding, Today, Evening check-in, Routines, Settings | Owner completes a full evening check-in on the phone |
| **S4 · Scheduler + stats** | Dispatcher, bundling, quiet hours, caps, nudge; heatmap UI; export UI; Notion import script (stats/export endpoints land in S2, D10) | One full day runs with real reminders |
| **S5 · Polish** | Visual pass, motion, empty states, README deploy guide | Owner uses it 7 days straight |

If S1 fails (no Workers-compatible Web Push), fallback: implement VAPID + `aes128gcm` encryption directly with WebCrypto.

---

## 12. Concepts the owner learns (one short note per session in `docs/CONCEPTS.md`)

| Session | Concepts |
| --- | --- |
| S1 | Serverless Worker vs long-running Express server · Web Push: subscription, VAPID, push service · service worker lifecycle |
| S2 | Data modelling from requirements · migrations · UTC vs local dates · idempotent upserts |
| S3 | Optimistic updates · API contract shared with Zod |
| S4 | Cron and scheduled jobs · idempotency with unique keys · rate limiting / caps |
| Phase 2 | OAuth 2.0 authorization code flow · refresh tokens · incremental sync |

Each note ends with one question for the owner.

---

## 13. Risks

| # | Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- | --- |
| 1 | Web Push library incompatible with Workers | Medium | High | Tested in S1; WebCrypto fallback |
| 2 | Access blocks PWA install | Medium | Medium | Bypass rules for manifest, icons, sw |
| 3 | Timezone / day-boundary bugs | High if careless | Medium | Time rules (§4.1) + dedicated tests |
| 4 | Notification fatigue | Medium | Medium | Bundling, caps, quiet hours |
| 5 | Built but not used | **High** | **High** | Small MVP; keep filling the Notion Log until S3 ships |

---

## 14. Open questions

1. **License** before the repo goes public: MIT (recommended) or AGPL.
2. **Action colour** and font: confirmed during S5 visual pass.
3. **Notion data import**: import the Notion Log in S4 (yes by default).
