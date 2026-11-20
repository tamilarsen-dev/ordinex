# Decisions

Changes to `docs/SPEC.md` after approval. Newest first.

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
