# Decisions

Changes to `docs/SPEC.md` after approval. Newest first.

## 2026-11-20 · S5 polish

### D27: Visual pass keeps the database look (D23) and spends motion on actions only
- **Icons:** `lucide-react` replaces the hand-drawn SVG paths in `ui.tsx` (one stroke family; named imports, so only used icons ship). Pages still use role names (`<Icon name="clock">`).
- **Motion answers what the person did:** the Today tick fills with the routine's colour and draws itself (law 4: satisfying); the nav highlight, Log tab underline and range pill slide; menus grow from the tapped cell; the heatmap reveals week by week when opened; a 160 ms fade between pages. No entrance animations on sections. `MotionConfig reducedMotion="user"` plus a CSS media query turn movement off when the phone asks.
- **Phone layout for Today:** only tick, name and status columns; the minimum (highlighted after a missed day) and time sit under the name, so the table no longer scrolls sideways. The done row no longer uses strikethrough.
- **Small fixes:** the spinner appears only after 300 ms; switching 28 ↔ 90 days in Log keeps the old data on screen while loading.

## 2026-11-20 · S4 scheduler

### D26: Notion import = CSV export → SQL file → `wrangler d1 execute`
- **Gap:** §14.3 says "import the Notion Log in S4" with no format.
- **Now:** `npm run import:notion -- <Log_all.csv>` (`scripts/import-notion.ts`, logic in `src/shared/notion-import.ts`) writes `notion-import.sql`. The owner runs it with `wrangler d1 execute`, locally first. No API endpoint and no Notion token.
- **Mapping:** one row = one day (`Jenis` empty or `Harian`; weekly and monthly rows are skipped). A routine column is any column whose filled cells are all `Penuh/Minimum/Lewat/Libur` → `full/minimum/missed/off`. It matches a routine **by name**, case-insensitive; `--map "Column=Routine"` renames it. No match → nothing is imported for that column. `Berhasil` + `Energi` become a review note (`mode` is `off` if every cell is `Libur`, otherwise `normal`; `sessions_done` is empty). Formula columns (`Basis`, `Poin`, `Skor`) are ignored: no points.
- **Safety:** every insert is `ON CONFLICT DO NOTHING`, so app data wins and a second run changes nothing. Empty rows (Notion rows made ahead of time) and dates after today are skipped. Ambiguous dates like `11/15/2026` are reported, not guessed.
- **Check-in `source`:** imported rows use `app`. Adding an `import` value would mean rebuilding the `checkins` table in SQLite for a one-time job.
- **Backdating:** a matched routine's `created_at` moves back to noon UTC of its earliest imported date. Otherwise D8 would start counting at the creation date, the imported days wouldn't count, and D9 would refuse edits to them.

### D24: How the dispatcher reads §6.2
- **Catch-up window:** a run sends reminders due in the last **15 minutes**, not 5. Cron runs can be late or skipped; `notification_log` stops duplicates, so a wider window only adds safety.
- **Claim, then send:** the run inserts the `notification_log` rows first (`ON CONFLICT DO NOTHING ... RETURNING`) and sends only what it claimed. Two runs at once can't send twice. If no device accepts the push, the rows become `failed`; they are not retried.
- **Bundling:** when something is due, reminders due within the next `bundle_window_min` minutes go in the same push and are logged as sent. A bundle has only an **Open** action, because Full/Minimum act on one routine.
- **Cap:** `max_push_per_day` counts pushes (rows sharing one `sent_at`), not reminders.
- **Quiet hours / cap:** due reminders are logged `skipped_quiet` / `skipped_cap` and not sent later.
- **Routine** reminders skip routines that already have any check-in today. **Nudge** = 2 h before `checkin_time`, lists the minimums of yesterday's missed routines; it has a **Minimum** action only when exactly one routine was missed.
- Due times compare as minutes since `day_end`, so a 00:30 reminder belongs to the day before (§4.1).

### D25: `GET /push/log` and "Recent reminders" in Settings
- **Now:** the last 40 `notification_log` rows with the routine name. Settings shows them as a table.
- **Why:** S4 is done when one full day runs with real reminders. The owner needs to see what was sent, skipped or failed without opening the Cloudflare dashboard.

## 2026-11-20 · S3b database UI

### D23: The UI looks like a database, not a to-do list (replaces D17's look)
- **Why:** the owner tried S3 on the phone: it worked, but the pill list felt like a to-do app. They came from a Notion log and want to see their days as rows and columns.
- **Now:** neutral white pages with a sidebar (desktop) or bottom bar (phone), large page titles, grey property rows, hairline tables, soft status tags (Done green, Minimum yellow, Missed red, Off grey). System UI font; Plus Jakarta Sans is removed. One action colour (blue).
- **Today** = page properties (week, target, done, check-in) + a Routines table: checkbox = full in one tap, Status cell opens a menu for minimum/missed/off. Long-press is gone.
- **Log** (new page, takes the Stats slot from §5): rows = days, columns = check-in mode, each routine, tomorrow's target, note; footer rows show 7- and 28-day consistency per routine. Any past cell can be changed (D9 already allows past dates). A Heatmap view shows the same data for 28 or 90 days.
- **Routines** and **Plan** are tables; a routine opens as a page with properties.

### D22: `GET /stats` returns one row per day
- **Now:** `/stats` adds `days: [{ date, off, review: { mode, sessions_done, tomorrow_target, note } | null }]`, oldest first like the cells.
- **Why:** the Log table needs each day's evening review next to the routine cells, in one call.

## 2026-11-20 · S3 core UI

### D21: `/today` returns today's saved review
- **Now:** `GET /today` adds `review: { mode, sessions_done, tomorrow_target, note } | null` for today's date.
- **Why:** "Edit" on Today reopens the evening check-in. Without the saved review the form started blank, and saving it overwrote the real review with defaults. The form now starts from the saved values and sends the saved `note` back.

### D20: `GET /api/off` returns the open Off mode period
- **Now:** `GET /off` → `{ period: { id, start_date, end_date, reason, … } | null }`, the period with no end date.
- **Why:** Settings needs to know whether Off mode is on. `/today.is_off` is also true when the evening review chose mode `off` (D6), which is not Off mode, so it can't drive the toggle.

### D15: A simple Plan screen ships in S3
- **Why:** §11 gives S3 no Plan screen, but Today shows the plan week and the check-in offers its topics. Plan = name, start date, weeks (title + comma-separated topics); weeks are numbered by position. Stats UI stays in S4.

### D16: Onboarding creates one session, "Main"
- **Why:** evening step 1 asks which sessions are done; onboarding made none. Only created if no session exists, so a retried onboarding doesn't duplicate it. Sessions are managed on the Routines screen.

### D17: Font and colours decided in S3 (was S5)
- **Now:** Plus Jakarta Sans Variable; tokens `paper`, `surface`, `line`, `ink`, `muted`, `act` (green), `sun` (completion only), light and dark. Details in the S3 plan.
- **Why:** S3 builds every screen; deciding later would mean restyling all of them.

### D18: `/today` returns the local `time`
- **Why:** the greeting needs the time of day, and the client must never read its own clock (§4.1).

### D19: Device list endpoint; the S1 test page is gone
- **Now:** `GET /push/subscriptions` → `{ id, endpoint, device_label, last_ok_at, created_at }[]`, never the keys. Enable notifications, send test and the device list live in Settings.

## 2026-11-20 · S2 final review follow-up

### D13: Past days use the current timezone when deciding if a routine existed
- **Now:** whether a routine was active on a past date is computed from `created_at` / `archived_at` in **today's** `settings.timezone`. After a timezone change, a routine's first or last day in stats can move by one day. Stored rows never change.
- **Why not fix:** a real fix needs a timezone history table. The effect is at most one day at the edges of a routine's life, only after travel, and nothing is lost.

### D14: CSV export keeps cells exactly as written
- **Now:** no `'` prefix for cells starting with `=`, `+`, `-` or `@`.
- **Why:** the only text in the export is the owner's own, so there is no outside attacker. A prefix would corrupt notes like "- did 2 problems" and break re-importing the file. If the export is ever shared with others, revisit.

### Also fixed in the follow-up
- `/today` and missed-yesterday filter check-ins by date only, so 100+ routines no longer hit D1's 100 bound-parameter limit.
- All errors now have the `{ "error": ... }` shape, including a malformed JSON body (`400 invalid_request`) and unexpected errors (`500 internal`, logged).
- Two simultaneous first `PATCH /settings` calls no longer return 500; the second one updates the new row.

## 2026-11-20 · S2 planning (approved by the owner)

### D5: The `settings` row is created at onboarding
- **Gap:** the spec did not say who creates the single `settings` row, or what `/me` returns before it exists.
- **Now:** no row until onboarding. `settings.id` is an integer with `CHECK (id = 1)`. The first `PATCH /settings` must include `name` and `timezone` (else `422 settings_incomplete`); other fields get the defaults from §4.2. `GET /me` returns `{ onboarded: false, settings: null }` until then. Every endpoint that needs "today" returns `409 not_onboarded` before onboarding.
- **Why:** "today" cannot be computed without a timezone, and a made-up default timezone would put check-ins on wrong days.

### D6: What counts as an "off" day
- **Now:** a date is off if it falls inside an `off_periods` range **or** its evening review has `mode = "off"`. A single routine-day is also left out when its check-in value is `"off"`.
- **Why:** §4.3 says "not off" but does not define it. Both ways the owner can say "today doesn't count" should behave the same way.

### D7: Off mode dates are inclusive
- **Now:** `[start_date, end_date]`, inclusive. `POST /off` starts today and returns the open period if one already exists. `DELETE /off` sets `end_date = today − 1`, or deletes the row if it started today, so today counts as a normal day again.

### D8: Consistency window edges
- **Now:** a routine-day counts only from the local date the routine was created until it was archived. **Today** counts in the denominator only once it has a `full`/`minimum` check-in. Nothing countable → `null`.
- **Why:** otherwise a new routine starts with weeks of "missed" days, and the ratio drops every morning before you've had a chance to do anything.

### D9: Check-in and review dates sent by the client
- **Now:** `date` is optional in `PUT /checkins` (default: the server's today). A date after today → `422 future_date`. Past dates are allowed, so a notification tapped after the day closed keeps its own date. The same rule applies to `PUT /reviews/:date`.
- The routine must have been active **on that date** (created on or before it, not archived by then): otherwise `422 routine_not_started` / `archived_routine`. A late tap on yesterday's notification still saves even if the routine was archived this morning. (Added after the final review.)

### D10: Stats and export endpoints are built in S2
- **Was:** §11 put stats and export in S4, while §7 lists their endpoints.
- **Now:** `GET /stats` and `GET /export.csv` are built and tested in S2. S4 builds the heatmap UI and the Notion import.

### D11: The evening review writes check-ins (`source: "review"`)
- **Gap:** `checkins.source` has a `"review"` value, but nothing said who writes it.
- **Now:** `PUT /reviews/:date` writes check-ins in the same D1 batch as the review. For each active routine scheduled that day whose session is in `sessions_done` and that has **no** check-in yet, it writes `full` (mode `normal`) or `minimum` (mode `minimum`). Existing check-ins from the app or a notification are never overwritten. Mode `off` writes nothing; the day is off through D6.
- **Re-saving** the review updates only the check-ins it wrote itself (`source = "review"`): their value follows the new mode, and they are removed when their session is unchecked or the mode becomes `off`. (Added after the final review.)

### D12: The test push can target a routine
- **Why:** `spike_actions` is gone, but the Full/Minimum buttons must stay testable on the phone before the S4 dispatcher exists.
- **Now:** `POST /push/test` accepts optional `{ routine_id }` and then sends a routine-style push for today. The push payload gains `checkin: { routine_id, date }`, and the service worker sends `PUT /api/checkins` with it. Without a body, the test push has only an **Open** action. The `spike_actions` table and `/api/spike/*` are removed (migration `0002`).

## 2026-11-20 · S1 planning

### D1 — Check-ins from notifications use `PUT /api/checkins`
- **Was:** §6.3 said `POST /api/checkins`; §7 listed `PUT /checkins`.
- **Now:** `PUT` everywhere (§6.3 updated).
- **Why:** a check-in is an upsert on `UNIQUE(date, routine_id)`. A retried tap from the service worker must not create a second row or fail.

### D2 — `notification_log.ref_id` is `NOT NULL DEFAULT ''`
- **Was:** `ref_id text|null`, with `UNIQUE(date, kind, ref_id)`.
- **Now:** `ref_id text NOT NULL DEFAULT ''`; `""` for kinds without a routine (§4.2 updated).
- **Why:** SQLite treats every NULL as distinct inside a UNIQUE constraint, so `checkin`, `morning` and `nudge` rows would never collide and retries could send duplicate pushes.

### D3 — Web Push: own VAPID + `aes128gcm` on WebCrypto (SPEC §11 fallback)
- **Tried first:** `@pushforge/builder` 2.0.5. Its README claims RFC 8291, but it sends the legacy `Content-Encoding: aesgcm` (draft-03). A test caught it.
- **Now:** `src/worker/push/encrypt.ts` (RFC 8291 + RFC 8188, one 4096-byte record) and `src/worker/push/vapid.ts` (RFC 8292, ES256 JWT signed with `jose`). No push library.
- **Proof:** `tests/encrypt.test.ts` reproduces the RFC 8291 §5 example byte for byte.
- **Key format:** `VAPID_PUBLIC_KEY` = raw P-256 public key, base64url. `VAPID_PRIVATE_KEY` = private key as a JWK JSON string. `npm run vapid:generate` prints both.

### D4 — S1 writes action clicks to a temporary `spike_actions` table
- **Why:** proves "action button → D1" without needing the full schema and the day-boundary rules, which land in S2. The table is dropped in S2.
