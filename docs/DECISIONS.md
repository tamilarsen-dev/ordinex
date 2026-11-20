# Decisions

Changes to `docs/SPEC.md` after approval. Newest first.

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
