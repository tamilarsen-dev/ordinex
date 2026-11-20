# ORDINEX — notes for Claude Code

Single-user personal OS web app (PWA): habits, evening check-ins, push reminders.
**Source of truth: `docs/SPEC.md`.** Read only the sections the current task needs. Log changes to the spec in `docs/DECISIONS.md`.

## Roles
- Claude writes the code. The owner (gameBoy) learns the concepts, runs deploys, and pushes to GitHub.
- After each session, add a short concept note to `docs/CONCEPTS.md`: concept → why → how it shows up in our code → one question for the owner. Written in Indonesian.
- Talk to the owner in Indonesian. All code, comments, UI text, and docs (except CONCEPTS.md and PANDUAN.md, which are learning docs for the owner) in English.

## Git rules
- Claude pushes to GitHub after commits/merges (`git push origin <branch>`). Never force-push or delete remote branches. Never run `wrangler deploy` unless asked; give the command instead.
- Claude commits locally after each stage/milestone (no need to ask). No `Co-Authored-By` or any Claude attribution in commit messages.
- One branch per session (e.g. `s3-core-ui`); merge into `main` only after the session's work is verified (tests green + owner confirms the deploy works).

## Stack (decided, do not re-litigate)
React + Vite + TS + Tailwind · TanStack Query · Recharts + custom SVG heatmap · Motion · vite-plugin-pwa (injectManifest)
Hono + Zod · Drizzle + D1 · one Cloudflare Worker serving static assets + `/api/*` + `scheduled()` cron every 5 min
Auth: Cloudflare Access (+ verify `Cf-Access-Jwt-Assertion` on `/api/*`) · Web Push with VAPID via WebCrypto · Vitest with workers pool

## Non-negotiable rules
- Timestamps in UTC. Calendar days as local `YYYY-MM-DD` in `settings.timezone`; day closes at `settings.day_end`. Never use the client clock for "today".
- No personal data in code (name, timezone, routines are DB rows). No secrets in the repo (`wrangler secret`, `.dev.vars`).
- No streaks, points, or badges. Consistency = (full + minimum) / scheduled non-off days.
- Notification sends are idempotent via `notification_log` UNIQUE(date, kind, ref_id).
- Settings never appear on the Today screen.

## Commands
- `npm run dev` · `npm test` · `npm run typecheck` · `npm run lint`
- `npm run db:migrate:local` / `npm run db:migrate:remote`
- Deploy (owner runs): `npm run deploy`

## Build plan
S1 push spike → S2 data + API → S3 core UI → S4 scheduler + stats + Notion import → S5 polish + README deploy guide.
Current session: **S4 scheduler + Notion import** (update this line when moving on).

## Working style
- Plan before coding; keep diffs small; run tests and typecheck before saying a step is done.
- Prefer checking current docs (Cloudflare, Hono, Drizzle) over memory; these APIs change.
- If something in the spec turns out wrong, stop and propose a change instead of silently deviating.
