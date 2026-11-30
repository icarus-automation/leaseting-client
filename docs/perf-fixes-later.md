# Performance fixes for later

These are recommended, but not now. Each one has a measured cost, but it carries more risk, needs a decision from you, or should wait for production evidence. Each entry says what has to be true before starting. Measurements are in [perf-audit.md](./perf-audit.md). The fixes to do now are in [perf-fixes-now.md](./perf-fixes-now.md).

The order is the suggested sequence once the "now" work has shipped.

## 1. Collapse the auth bootstrap chain

- **Measured:** every full page load (refresh, new tab, deep link, sign-in) runs `GET /users/me` → `GET /auth/organization/list` → `POST /auth/organization/set-active` back to back, before any page data. On Slow 4G the chain ends at 1.1–1.6 s (2.9 s with an empty cache), versus ~0.3–0.4 s locally. The POST writes the session row on every load and wipes the client's 20 s GET cache.
- **Where:** `leaseting-client/src/app/core/auth/auth.service.ts:123-197`. It calls `set-active` even with a single organization (`:171`).
- **Plan:** have `/users/me` also return the session's active organization id and the caller's organizations (additive fields). The client then skips `set-active` when the session already has the right organization, which leaves one round trip.
- **Expected gain:** −2 sequential round trips per full load, about 0.4–0.6 s on slow links.
- **Why not now:** it's the sign-in path. Google sign-in with an invitation chooses a different organization (`:172-184`), and the "wrong app" sign-out path must keep working.
- **Start when:** the "now" fixes have shipped and you can test Google sign-in with an invitation end to end.
- **Flags:**
  - API contract: `/users/me` gains fields. Residence Care parses it with a non-strict `z.object` (`leaseting-residence-care/src/lib/schemas.ts:218`), so extra fields are safe there.
  - Deploy order: the client must still work against the old `/users/me`, because it deploys before the API.

## 2. Cheaper floor-plan encoding, served without the API in the path

- **Measured:**

  | Map variant encode (2400×1800 photographed plan) | Time | Output |
  | --- | --- | --- |
  | WebP q90 near-lossless (current) | 2,455 ms (4,211 ms inside the API) | 181 kB, larger than the 177 kB source |
  | WebP q90 lossy | 615 ms | 60 kB |

  Every view of a cached variant also costs one R2 GET through the API (185–222 ms typical from this machine, 1,075 ms max) and is buffered in memory. The S3 client has no request timeout.
- **Where:**
  - `leaseting-api/src/core/media/media-registry.ts:36-40` (`FLOOR_MAP`)
  - `src/core/media/media.controller.ts:13-34`
  - `src/core/media/media-variant.service.ts:31`
  - `src/core/storage/r2-storage.service.ts:14`
- **Plan:**
  1. Switch the map variant to lossy WebP q85–90 and bump `VARIANT_REV`.
  2. Serve variants from R2's public domain or a CDN domain (or redirect), so views skip the API.
  3. Stream cache hits instead of buffering them.
  4. Set request and connection timeouts on the S3 client.
- **Expected gain:** the first encode is 4× faster and the plan download is 3× smaller (about −2 s on Slow 4G). Cached views lose one R2 round trip, and the API stops holding images in memory.
- **Why not now:** tap-to-fill reads plan pixels (`leaseting-client/src/app/modules/properties/plan-trace/`), and near-lossless was likely chosen to keep edges clean. Lossy output needs a tracing check first. The "now" Task 2 already removes the wait for the uploader.
- **Start when:** Task 2 has shipped, and the plan-trace spec plus a manual trace pass on lossy output.
- **Flags:**
  - Data: bumping `VARIANT_REV` regenerates every variant, and old derived objects stay in R2.
  - API contract: `planImageUrl` / `planThumbUrl` change host. These are staff-client only, and Residence Care doesn't use `/media`.

## 3. One dashboard summary endpoint

- **Measured:** after the auth chain, the dashboard sends 8 data calls. Warm, they take 124 ms in parallel versus 162 ms sequentially, because each call pays the same per-request overhead. The cards are drawn from 50 unpaid bills (14 kB, 40 kB at 20× data), 50 leases and 50 properties. On Slow 4G, sign-in → dashboard data took 3.0 s.
- **Plan:** add `GET /dashboard/summary` returning the counts and the few rows the cards show, computed in SQL. Keep the existing endpoints.
- **Expected gain:** 8 requests become 1, and the payload stops growing with unpaid bills.
- **Why not now:** it's a new endpoint plus a client rewrite of the home page. That's a medium-size change, not a quick win.
- **Start when:** the next time the dashboard is worked on.
- **Flags:** additive endpoint, so there's no Residence Care impact. The client needs a fallback until the API is deployed.

## 4. Aggregate reports in SQL

- **Measured** (1× → 20× data):
  - parking revenue 44 → 378 ms (5,960 sessions materialized for a 17.5 kB response)
  - delinquency 26 → 83 ms
  - A/R aging summary 25 → 43 ms
  - revenue by resident 21 → 36 ms (payload 4.8 → 58 kB)

  Postgres runs the parking query in 2.2 ms. The time is Prisma building rows plus the JS aggregation.
- **Where:** `leaseting-api/src/modules/reports/parking-reports.service.ts:38-63` and `src/modules/reports/delinquency.service.ts:63`.
- **Plan:** compute totals and groupings with `groupBy` or `$queryRaw` inside the tenant transaction, and look up names only for the grouped keys.
- **Why not now:** today's data is small (342 ms of the 378 ms appears only at 20× volume), and report totals must match exactly.
- **Start when:** a busy parking month gets close to ~5k paid exits, or report pages feel slow. Prove equality with a before/after diff of normalized responses on the same data.
- **Flags:** no contract change. Numbers must not change.

## 5. Compact calendar events

- **Measured:** one month of `GET /calendar/events` grew from 8.7 kB to 152 kB at 20× bills (37 → 55 ms). It issues 30 queries, including six empty `IN (NULL)` lookups.
- **Where:** `leaseting-api/src/modules/calendar/calendar.service.ts:92-130`.
- **Plan:** return per-day, per-type counts for month view, and load a day's or week's events on demand. Skip relation lookups when the id list is empty.
- **Why not now:** it changes the response shape and the calendar UI, and current payloads are small.
- **Start when:** the portfolio grows enough that a month's payload passes ~100 kB.
- **Flags:** contract change on a staff-only endpoint (Residence Care doesn't call it). Ship it as a new parameter or endpoint, because the client deploys first.

## 6. One membership lookup per request

- **Measured:** every authenticated request runs `members` twice: `AudienceGuard` (`leaseting-api/src/core/auth/audience.guard.ts:31-39`), then `AccessContextService` (`src/core/auth/access-context.service.ts:71`). That's 1 of the ~8 queries on every request, about 0.5–1 ms plus Prisma CPU.
- **Why not now:** this is not a drop-in swap.
  - `AudienceGuard` matches a membership of any status, while `AccessContextService` matches only ACTIVE ones.
  - `audienceOf(null)` returns `'staff'` (`src/core/auth/organization-roles.ts:35-38`).
  - Reusing the access context would therefore change how deactivated resident and parking accounts are rejected: today they get the audience rejection message, and afterwards they'd pass as "staff" and reach the permission guard instead.
  - The gain is small for auth code.
- **Plan** (behavior-preserving):
  1. Have `AccessContextService` load the membership once without the status filter, and expose the raw role for audience decisions.
  2. Gate permissions and property scope on `status === ACTIVE` as today.
  3. Change `AudienceGuard` to read from `resolve(request)`.
  4. Keep the no-active-organization branch as it is: the two queries can pick different rows there.
- **Start when:** someone is already working in the auth guards.
- **Flags:** runs on Residence Care requests too. Add specs for deactivated resident, parking and staff members before changing anything.

## 7. Badge counts on an interval instead of every navigation

- **Measured:** once the 20 s cache expires, every route change sends `GET /payment-submissions/pending-count` and `GET /maintenance-requests?limit=1&status=OPEN` (8 and 17 queries, 12–18 ms each).
- **Where:** `leaseting-client/src/app/layout/sidebar/sidebar.ts:38`.
- **Plan:** refresh while the tab is visible on an interval (e.g. 60 s), plus after the app's own mutations.
- **Why not now:** it's a behavior change (badges can lag by up to the interval), and the gain is small.
- **Start when:** you've decided how stale a badge may be.

## 8. Batch each handler's tenant reads

- **Measured:** the RLS wrapper runs every Prisma call as its own transaction (`leaseting-api/src/core/database/tenant-context.ts:14-27`). Six reads cost 18.2 ms and 16.9 ms of Node CPU this way, versus 10.0 ms and 8.1 ms in one transaction. That benchmark used an interactive transaction. The batched form below is **not measured yet**.
- **Plan:** for hot read-only handlers that already run reads in parallel, run them as one `$transaction([set_config(org, true), ...reads])`. The org id stays transaction-local, and no connection is held across non-database work.
- **Why not now:** the gain is unverified, and it touches the RLS path.
- **Start when:**
  - you've benchmarked the batched form as `app_user` against the seeded DB, and
  - production shows API CPU pressure (see item 10).
- **Guardrails:**
  - Test as `app_user`, never the superuser. The local `DATABASE_URL` is the superuser and bypasses RLS.
  - Run the RLS spec plus a cross-tenant probe.

## 9. Initial bundle over budget

- **Measured:** 775.9 kB raw / 177.5 kB transfer against the 700 kB warning budget (`leaseting-client/angular.json:53`). Cold `/login` on Slow 4G: first contentful paint 3.6 s. The largest parts are PrimeNG 158 kB, Angular core 147 kB and the full Aura preset 106 kB.
- **Plan:** move PrimeNG `Toast` and `ConfirmDialog` from `src/app/app.ts` into `main-layout`, then rebuild and measure.
- **Why not now:** the gain is unknown until a build shows it.
- **Start when:** after the "now" work, as a measured experiment.
- **Flags:** a toast shown on the login page would need its own host.

## 10. One transaction per request (full RLS rewrite)

- **What it is:** set the org id once per request and run all of that request's queries in one interactive transaction.
- **Why not now:** it moves tenant isolation for 280 call sites in 56 services, including the Residence Care portal. The risks:
  - **Cross-tenant leak:** if the org id outlives its transaction (session-level setting, shared transaction handle, request context leaking into fire-and-forget work), one organization can read another's data. This would likely appear only in production, because local runs as the superuser and unit tests mock Prisma.
  - **Silent empty data:** any call that misses the transaction handle gets zero rows from RLS instead of an error.
  - **Breaks working code:**
    - 11 files retry on duplicate-key errors, which can't work inside one transaction (e.g. ticket codes at `src/modules/parking-operations/parking-sessions.service.ts:126-130`).
    - 83 `runInTenantTransaction` call sites can't nest.
    - A late error would roll back earlier writes that persist today.
  - **Pool exhaustion:**
    - Connections would be held across R2 uploads, image transforms, AI calls, SMS, email and PDFs, with a pool of 10 (pg default, `src/core/database/prisma.service.ts:13`).
    - Prisma's 5 s interactive-transaction timeout would kill long handlers.
- **Start when:** the VPS shows the API is CPU-bound under real use, meaning high container CPU or response times rising with concurrent staff. Then first consider a second API container, which needs no code change.
- **Guardrails if done:**
  - Keep the org id transaction-local.
  - Exclude streaming, upload and AI handlers.
  - Test as `app_user` with a cross-tenant probe.
  - Load-test the pool.

## 11. Better Auth session cookie cache

- **What it is:** cache the session in a signed cookie so requests skip the session and user lookups (2 queries per request).
- **Why not now:** it's a behavior change. Sign-out of other devices, admin bans and Residence Care account deletion would take effect only when the cache expires. Deactivated staff still lose access at once, because the membership check reads the database every request. How it interacts with the bearer tokens the Residence Care app uses is not verified.
- **Start when:** you've decided an acceptable revocation delay, and the Residence Care bearer flow is tested with the cache on.
- **Flags:** affects Residence Care sessions.
