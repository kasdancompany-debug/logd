# LOGD — *Every shift, logged.*

The digital operating binder for independent cafés, bakeries and restaurants.

**Starter ($29/location):** temperature logs with corrective actions, opening/closing/cleaning checklists,
maintenance schedules, photo evidence, kitchen tablet with staff PINs, printable inspection reports, CSV,
monthly "what LOGD did for you" report.

**Professional ($49/location):** everything above plus instant **text alerts** (warm fridge, missed checks,
slow cooling), **cooling logs with two-stage timers**, **delivery checks** (probe, invoice photo,
accept/reject), a one-tap read-only **inspector link** (90 days), QR stations, email alerts, weekly summary
and certification reminders. Trials get everything.

> Rename the product in one place: `src/lib/brand.ts`.

---

## Run it locally (zero setup)

```bash
npm install
npm run dev
```

Open http://localhost:3000 and click **Start free**. There is nothing to configure: an embedded
Postgres (PGlite) lives in `./.data` and migrates itself, and emails are printed to the console.

Optional demo data (stop the dev server first): `npm run seed` → sign in as
`owner@kasdan.test` / `kasdan-demo-2026` (staff PINs: Maria `1234`, Sam `2468`).

```bash
npm test          # 48 tests: schedules, tenant isolation, idempotency, cron, plans, cooling, deliveries, texts, inspector links
npm run lint
npm run build
```

---

## How it works (and why it doesn't break)

| Design choice | Why it matters |
|---|---|
| **No task-generation job.** A checklist's schedule + the location's local date *is* the task instance (`D2026-12-03`, `W2026-11-30`, `M2026-12`). | Nothing has to run at 4 a.m. for Monday's checklist to exist. There's no job to fail. |
| **Partial unique indexes** on `(item, period)` for completions and `(unit, day, slot)` for temperature slots. | Two people tapping at once can't create duplicates — the database refuses. |
| **Append-only records.** Undo = void with reason; corrections = new row + old row marked superseded. Range limits are snapshotted per reading. | Inspectors and insurers can trust the history. Editing a fridge's range never rewrites the past. |
| **Notification ledger.** Each alert has a key (`overdue:<list>:<period>`) claimed with `INSERT … ON CONFLICT DO NOTHING` before sending; released on failure. | At-most-once alerts even with overlapping cron runs, automatic retry when the email provider is down. |
| **Cron is idempotent and observable.** `/api/cron` every 15 min; each run is recorded in `job_runs`; errors email `PLATFORM_ADMIN_EMAILS`; `/admin` shows "Cron health: STALE" if it stops. | You find out about failures before customers do. |
| **Time-zone correct.** All schedule maths uses the location's IANA zone (DST-safe, tested). | 9 a.m. means 9 a.m. in Halifax and in Vancouver. |
| **Billing never locks records.** Trial → 7-day grace → logging pauses; history/export always work. | No angry 7 a.m. phone calls because a card expired. |
| **Staff use PINs, not accounts.** Shared-tablet sessions are scoped to that tablet's URL and expire after 15 min idle. | Sign up Sunday, whole team logging Monday — no emails or app installs. |
| **Photos in Postgres** (resized client-side to ~80 KB). | One fewer service to configure. Move to object storage once the DB passes a few GB (the `photos` table is isolated for exactly that). |

### Security

- **Tenant isolation:** every service function takes an `Actor` and filters by `business_id`; every
  write re-checks ownership. Covered by tests in `tests/services.test.ts` ("tenant isolation").
  Postgres row-level security can be added as defence-in-depth, but isn't relied on.
- Passwords and PINs: scrypt with per-secret salt. Session tokens: 256-bit random, only the SHA-256
  is stored. Cookies: `httpOnly`, `secure` in production, `sameSite=lax`.
- Rate limiting (Postgres-backed, works on serverless): login, signup, PIN attempts per tablet and per person.
- QR/kiosk links are 192-bit random tokens; rotate one in Setup if a tablet is lost (kills its sessions).
- Stripe webhooks: signature-verified and de-duplicated by event ID.
- CSV export neutralises spreadsheet formula injection.

### Code map

```
src/db/schema.ts             Data model (one file)
src/lib/schedule.ts          The entire recurring-task engine (pure, tested)
src/lib/time.ts              Time-zone maths (Intl only, no deps)
src/lib/templates.ts         Café / bakery / restaurant / food truck / commercial kitchen starters
src/lib/services/*           Business logic (no Next.js imports → unit-testable)
src/app/actions/*            Server actions (auth, records, management, billing)
src/app/app/*                Manager app: Today, Records, Setup, Team, Billing, Settings
src/app/k/[token], s/[token] Kitchen tablet and QR station pages (PIN sign-in)
src/app/api/cron             Alerts, weekly summary, certification reminders, housekeeping
src/app/api/stripe/webhook   Subscription sync
src/app/admin                Platform admin (MRR, activity, cron health)
```

---

## Going live (about 30 minutes)

**1. Vercel + database.** vercel.com → *Add New → Project* → import `kasdancompany-debug/logd`.
Open *Storage → Create → Neon (Postgres)* and connect it to the project — it sets `DATABASE_URL` and
`DATABASE_URL_UNPOOLED` automatically. Add env vars `APP_URL` (your URL), `CRON_SECRET` (any long random
string) and `PLATFORM_ADMIN_EMAILS` (your email). Deploy — the build runs migrations first. Check that
`/api/health` returns `{"ok":true}`.

**2. Alerts every 15 minutes (free).** GitHub → repo → *Settings → Secrets and variables → Actions* → add
`APP_URL` and `CRON_SECRET` (same values). `.github/workflows/cron.yml` then calls `/api/cron` every 15
minutes. `vercel.json` also runs it daily as a safety net (Vercel Hobby only allows daily crons).

**3. Email — Resend.** Verify your domain, create an API key, set `RESEND_API_KEY` and `EMAIL_FROM`.
Until then emails (including password-reset links) only appear in Vercel's logs.

**4. Billing — Stripe.** With your **test** key: `STRIPE_SECRET_KEY=sk_test_... APP_URL=https://your-url npm run stripe:setup`.
It creates the three plans (monthly + yearly, CAD) and the webhook, and prints every `STRIPE_*` variable to
paste into Vercel. Enable the Customer Portal. Test with card `4242 4242 4242 4242`. Re-run with the live
key when ready. Register for GST/HST and set `STRIPE_AUTOMATIC_TAX=1` before charging Canadians.

**4b. Text alerts — Twilio.** Create an account, buy a Canadian number (~US$1–2/mo, texts ~1¢ each), and set
`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM`. Owners turn texts on in Settings → Text alerts
(with a "send me a test text" button). Without these variables texts are printed to the logs.
Optional: `BOOKING_URL` (Calendly/Cal.com) adds "Book a free setup call" to new customers' onboarding.

**5. Domain.** Add it in Vercel → *Domains*, update `APP_URL` (Vercel and GitHub), re-run `stripe:setup`.

**6. Monitoring.** Point UptimeRobot (free) at `/api/health`. `/admin` shows cron health and inactive customers.

> Vercel Hobby (free) is fine for the Kasdan pilot, but its terms are non-commercial — switch to Pro
> (US$20/mo) before the first paying customer.

**Backups:** Neon keeps point-in-time history (window depends on plan). Owners can also download a full
JSON export any time (Settings).

### Realistic monthly infrastructure cost (verify current pricing)

| | Pilot (Kasdan + a few) | ~170 locations |
|---|---|---|
| Vercel | free (pilot) | US$20 (Pro) |
| Neon Postgres | free tier | ~US$19–25 |
| Resend | free (3k emails/mo) | ~US$20 |
| Twilio texts | ~US$2 | ~US$10–30 (number + ~1¢ per text) |
| Domain | ~C$2 | ~C$2 |
| Stripe fees | — | ~2.9% + C$0.30 per charge ≈ C$350/mo on C$10k MRR |
| **Total** | **≈ C$0–5/mo** | **≈ C$95/mo + ~3.5% of revenue** |

No AI APIs, no SMS, no per-seat vendor costs.

---

## Before charging real customers

- [ ] Lawyer review of `/privacy` and `/terms` (placeholders), and a PIPEDA-compliant privacy contact.
- [ ] Trademark search + register the name (CIPO in Canada, USPTO later). Buy the domain.
- [ ] Confirm default temperature ranges with your public health unit; the app never claims they're regulatory requirements.
- [ ] Stripe Tax / GST-HST registration.
- [ ] Run it at Kasdan for 30 days. Fix every annoyance your staff mention.

## Roadmap (deliberately small)

- Offline queue for readings when Wi-Fi drops (service worker) — kept out of v1 on purpose: offline
  caching is the #1 source of "it shows old data" bugs.
- Wireless temperature sensors (later; strong retention + ARPU upgrade).
- Plan-based feature gating (all features currently available on every plan).
- Postgres RLS policies as a second isolation layer.
