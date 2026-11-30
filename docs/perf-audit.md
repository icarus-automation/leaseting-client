# Performance audit: admin web app and API

Measured 2026-11-27 on the local stack (client `de340b0`, API `dd618d0`). This document recommends changes only. No code was changed.

Action lists: [perf-fixes-now.md](./perf-fixes-now.md) (Q1–Q5, ready to implement) and [perf-fixes-later.md](./perf-fixes-later.md) (everything else, each with what has to be true before starting).

## Summary

- **The Brickstone "Loading plan…" is real slowness, not a hang.** The first view of a newly uploaded plan took **5.8 s** to appear, even with storage latency removed. 2.5–4.2 s of that is one near-lossless WebP encode. Production adds about four R2 round trips (≈200 ms each from here) and a slower CPU. On a slow link, even a plan that is already encoded takes **7–10 s**: the property page's JavaScript, three chained requests and the image download run one after another.
- **Images are the largest download in the app.** The dashboard pulls **1.95 MB of PNG** for pictures shown at 40–130 px. Every other page pulls ~0.5 MB for a 40 px avatar and a 110 px logo. On Slow 4G the dashboard backdrop alone took 9.8 s, and the avatar held up a 241-byte API response for 2.15 s.
- **Every full page load starts with three back-to-back auth calls** (`/users/me` → organization list → `set-active`) before any page data. That costs 0.4–0.6 s on a slow link.
- **The API is CPU-bound per request, not database-bound.** A bare count costs 8 queries and ~12 ms warm. The RLS wrapper turns every Prisma call into its own transaction. Postgres itself answered every measured query in under 3 ms, even at 20× data.
- **Two reports and the calendar grow with data.** At 20× volume, parking revenue went 44 → 378 ms and the calendar month payload grew 8.7 → 152 kB.
- **Things that are fine:** there are no N+1 loops (Prisma batches relations), no measured missing indexes, no pool contention, and revisits within 20 s are 70–200 ms thanks to the client cache. Details are in "Measured and fine".

## How it was measured

| What | How |
| --- | --- |
| Bundle sizes | `ng build --configuration production --stats-json`, then esbuild metafile analysis. Route cost is counted beyond the app shell (initial chunks plus `main-layout`). |
| Page loads | The production build, served with brotli and long-cache headers like a CDN, driven in system Edge (Playwright, 1440×900). Two profiles: **local** (no throttling) and **Slow 4G** (150 ms RTT, 1.6 Mbps down, 4× CPU slowdown). The sweep covered sign-in, every sidebar page twice, and 24 deep links (refresh or new tab, HTTP cache warm), plus two empty-cache loads. "Data ready" is the end of the last API response. |
| API | The API build at HEAD on :8123 against a copy of your seeded DB (`lease_linq_perf`), as `app_user`, so RLS is enforced as in production. A `node -r` preload timed every HTTP request, every pg query (text, duration, rows, pool wait) and every R2 call, with no app changes. Endpoint latency is warm and sequential (3 warm-up + 15 runs, p50 and p90). |
| CPU | An in-process V8 CPU profile while replaying the dashboard's 8 parallel calls 40 times. |
| Data growth | Parking sessions copied to 20× (642 → 12,840) and lease bills to 20× (45 → 864) in the scratch DB, then the affected endpoints re-run. |
| Floor plan | The seed has no plan image (`prisma/seeds/prod-data.ts:370` sets `planImageKey: null`). A phone-photo-like plan was uploaded through the real API with storage redirected to a scratch folder, so nothing was written to R2. Real R2 latency was measured separately with read-only requests. |

Caveats:

- Local data is small (10 units, 45 bills), so absolute API times are lower than in production. Query counts, CPU per request and growth at 20× are the transferable numbers.
- R2 latency is measured from this machine, not the VPS. Re-check it from the VPS before sizing the floor-plan fix.
- Throttled "ready" times for deep links include image re-downloads, because the test server sends no ETag. Vercel would answer those with 304s. The tables below use data-ready time and first contentful paint (FCP), which don't depend on that.

## Findings ranked by user impact

| # | Finding | Measured | Type | Risk |
| --- | --- | --- | --- | --- |
| 1 | Floor-plan variant is encoded on first view (Brickstone) | 5.8 s to show a fresh plan, with zero storage latency | Q4 quick win + L1 larger change | low / medium |
| 2 | Kit and brand images are 10–50× oversized | 1.95 MB on the dashboard, 0.5 MB on every page | Q1 | low |
| 3 | Property page JS weight and request chain | 7.0 s (warm shell) to 10.2 s (empty cache) to data on Slow 4G | Q2, Q3 | low |
| 4 | Three sequential auth calls on every full load | Chain ends at 1.1–1.6 s on Slow 4G, before any page data | L2 | medium |
| 5 | Dashboard fan-out: 8 calls plus 50-row lists to draw cards | Burst 124 ms warm (1×), 163 ms (20×) vs ~15 ms per call | L6 | medium |
| 6 | Per-request API CPU (RLS wrapper, auth lookups) | 8 queries / 12 ms for a count; main thread 95 % busy in a burst | Q6 + L3 | medium / high |
| 7 | Reports aggregate in JS | Parking revenue 44 → 378 ms at 20×; delinquency 26 → 83 ms | L4 | medium |
| 8 | Calendar month payload grows linearly | 8.7 → 152 kB at 20× bills | L5 | medium |
| 9 | Initial bundle over its own budget | 775.9 kB raw / 177.5 kB transfer vs 700 kB; login FCP 3.6 s on Slow 4G | L7 | low–medium |
| 10 | Duplicate in-flight GETs; badge refetch on navigation | 3× the same properties call on /settings/users; 2 extra calls per navigation | Q5, Q7 | low |

## Quick wins (low risk, small change)

Ordered by user impact.

### Q4. Generate floor-plan variants at upload, not on first view

- **Where:** Properties → floor plan, the first view after any plan upload. This is the Brickstone "Loading plan…".
- **Measured:** on a fresh upload, the plan appeared **5,772 ms** after navigation. The single media request took 5,136 ms, of which storage was under 5 ms (stubbed) and the encode was the rest. The same image, once encoded, showed in 682–715 ms. Upload itself: 1,568 ms.
- **Cause:** `FloorsService` uploads only the source (`leaseting-api/src/modules/properties/floors.service.ts:71`, `:174`). The 2048 px map variant and the thumbnail are built lazily inside the first `GET /media/...?v=map` (`src/core/media/media-variant.service.ts:29-60`). On a miss that request makes four R2 calls: GET derived (miss), GET source, HEAD derived, PUT derived.
- **Fix:** after `uploadObject` succeeds, start `MediaVariantService.ensureVariant` for `map` and `thumb` without awaiting it, and log any failure. `ensureVariant` already dedupes in-flight builds by key (`media-variant.service.ts:13-27`), so a view that arrives mid-build waits only for the remainder instead of starting a second encode.
- **Expected gain:** the uploader's first view drops from 5.8 s to the cached path (~0.7 s locally) once the build finishes, about 2.5–4.2 s after upload on this machine. Every other first viewer gets the cached path.
- **Risk:** low. No API contract change. R2 writes happen earlier but are the same objects. With multiple API replicas, the in-flight dedupe is per process.

### Q1. Resize and convert the Kit and brand images

- **Where:** Dashboard (Kit card), and the app shell on every page (logo, header Kit avatar).
- **Measured** (natural size, file size, rendered size):

  | File | Natural | PNG | Shown at | WebP q82, same pixels |
  | --- | --- | --- | --- | --- |
  | `public/kit/kit-dashboard-backdrop.png` | 1254×1254 | 1,387 kB | 128×130 | 27 kB |
  | `public/kit/kit-thinking.png`, `kit-sad.png` (5 poses) | 1536×2048 | 208–222 kB | 56×123 | 45–47 kB |
  | `public/kit/square/kit-head-*.png` | 2048×2048 | 355–384 kB | 40×40 | 57–60 kB |
  | `public/brand/leaseting-lockup-on-dark.png` | 4500×1500 | 139 kB | 110×37 | 86 kB |

  On Slow 4G the backdrop took **9.8 s** and the two poses 3.9–4.0 s on the dashboard. The 384 kB avatar downloading alongside `GET /calendar/properties` held that 241-byte response to **2,150 ms** on the first Calendar visit.
- **Cause:** source art is served as-is: `shared/ui/kit/kit-card.css:11`, `core/kit/kit.model.ts:20-24`, and `shared/ui/brand-logo/brand-logo.html:3-7` (`ngSrc` with `width="4500"`, which also preloads it via `priority`).
- **Fix:** export each image at 2× its rendered size (backdrop ~256 px, poses ~112×246, heads 80 px, lockup ~220×74) as WebP, keeping PNG only if you need a fallback. Fix the `ngSrc` width and height to the real asset.
- **Expected gain:** dashboard image weight goes from ~1.95 MB to well under 100 kB (WebP at the *current* pixel size is already 27 kB for the backdrop). The shell drops ~0.45 MB per first visit. On slow links this also removes the bandwidth contention that delays API responses.
- **Risk:** low. Visual only, so check the crispness of the 40 px head on 2× screens.

### Q2. Load Konva and FilePond only when needed

- **Where:** property detail (Konva and FilePond), Properties list and Tenants list (FilePond).
- **Measured:** property detail costs **916 kB raw / 258 kB gzip** of JavaScript beyond the shell, in 103 files: PrimeNG 232 kB, Konva 180 kB, FilePond and plugins 182 kB, page code 145 kB. Konva sits in the page's entry chunk (313 kB raw / 88 kB gzip). FilePond is a 185 kB / 56 kB-gzip chunk. On Slow 4G with an empty cache, the property page's first API call started **3.3 s** after the auth chain ended, the time spent loading 431 kB (brotli) of scripts. FCP was 6.2 s, against 4.9 s for the dashboard.
- **Cause:** `import Konva from 'konva'` at `modules/properties/components/floor-map-editor/floor-map-editor.ts:16`, although the editor renders only in map mode (`property-detail.html:218`). FilePond is imported statically by `shared/ui/image-dropzone/image-dropzone.ts:15`, which lives inside the property, floor and resident form dialogs that list pages carry closed.
- **Fix:** wrap `<app-floor-map-editor>` in `@defer (when mapMode())`, and wrap the form dialogs (or the dropzone inside them) in `@defer` triggered by opening the dialog. `viewChild(FloorMapEditor)` at `property-detail.ts:109` is a value reference that keeps Konva eager, so change it to a template-ref locator (`viewChild<FloorMapEditor>('mapEditor')`).
- **Expected gain:** about **−120 kB gzip** on property detail (≈51 kB Konva + ≈56 kB FilePond + ≈12 kB image-preview plugin), roughly −0.6 s transfer plus parse time on Slow 4G. About −68 kB gzip on the Properties and Tenants lists.
- **Risk:** low. First open of map mode and of each dialog waits for one chunk. Check that dialogs still open with their initial values and that the map editor's tap-to-fill still works.

### Q3. Start the plan download from the property response, and fetch it once

- **Where:** property detail, both the floor plan viewer and map mode.
- **Measured:** the property page is a three-step chain: `GET /properties/:id` → `GET /floors/:id` → plan image. On Slow 4G the floor call took 770–801 ms and the plan image started 7.06 s after navigation (empty cache). Entering map mode re-downloads the same 185 kB plan (second media request observed).
- **Cause:** `loadProperty` → `selectFloor` → `loadFloor` (`modules/properties/pages/property-detail/property-detail.ts:158`, `:173`, `:381`), although the property response already includes each floor's `planImageUrl` (`leaseting-api/src/modules/properties/properties.service.ts:178`). The viewer's `<img>` has no `crossorigin` (`components/plan-load-frame/plan-load-frame.ts:33`), while the editor loads with `crossOrigin: 'anonymous'` (`floor-map-editor.ts:177`). The API answers with `Vary: Origin`, so the browser keeps two cache entries.
- **Fix:** as soon as the property arrives, start an `Image()` preload of the selected floor's `planImageUrl` in parallel with `GET /floors/:id`. Set `crossorigin="anonymous"` on the viewer image (via `createPlanBoardLoad` options) so viewer and editor share one cached response.
- **Expected gain:** removes one serial hop before the image (~0.8 s on Slow 4G, ~70 ms locally) and one 185 kB download per map-mode entry.
- **Risk:** low. The API already returns `Access-Control-Allow-Origin` for the app origin on media.

### Q6. One membership lookup per request

- **Where:** every authenticated API request.
- **Measured:** each request runs 4 identity queries before the handler: session, user, and `members` twice.
- **Cause:** `AudienceGuard` queries `member.findFirst` (`leaseting-api/src/core/auth/audience.guard.ts:32-40`), then `AccessContextService` queries the same membership again (`src/core/auth/access-context.service.ts:71`). The service already caches per request in a `WeakMap`.
- **Fix:** have `AudienceGuard` read the role from `AccessContextService.resolve(request)`.
- **Expected gain:** 1 of the ~8 queries on every request (0.5–1 ms plus Prisma CPU each). Small per request, but it applies to every request, including Residence Care's.
- **Risk:** medium, **not a drop-in swap**. `AudienceGuard` matches a membership of any status, while `AccessContextService` matches only ACTIVE ones, and `audienceOf(null)` is `'staff'`. Reusing the access context as-is would change how deactivated resident and parking accounts are rejected. The behavior-preserving version is in [perf-fixes-later.md](./perf-fixes-later.md) §6, and this item moved there.

### Q5. Share in-flight GETs in the client cache

- **Where:** Settings → Users (other pages with several components on one list are likely too).
- **Measured:** `/settings/users` sends `GET /properties?page=1&limit=50` **three times in parallel**. Each costs ~20 ms and 18 queries on the server.
- **Cause:** `cacheWireResponseInterceptor` caches only completed responses (`core/http/cache.interceptor.ts:42-60`), so concurrent identical GETs all reach the network.
- **Fix:** keep a map of pending requests by `urlWithParams` and return the shared observable (`shareReplay(1)`) until it completes.
- **Expected gain:** two fewer requests on that page. Server load drops wherever components duplicate a read.
- **Risk:** low. Errors must still reach every subscriber, and the entry must be removed when the request errors.

### Q7. Badge counts on every navigation

- **Where:** the app shell sidebar.
- **Measured:** once the 20 s cache expires, every route change sends `GET /payment-submissions/pending-count` and `GET /maintenance-requests?limit=1&status=OPEN` (8 and 17 queries, 12–18 ms warm each), as seen on the Leases and Work Orders navigations.
- **Cause:** `layout/sidebar/sidebar.ts:38` refreshes on every `NavigationEnd`.
- **Fix:** refresh on an interval while the tab is visible (e.g. 60 s), plus after mutations the app already knows about.
- **Expected gain:** two fewer requests per navigation. Small.
- **Risk:** low. Badges can lag by up to the interval, which is a behavior change.

## Larger changes

Ordered by user impact.

### L1. Cheaper floor-plan encoding, served without the API in the path

- **Where:** floor plans (viewer, map editor, floor thumbnails).
- **Measured** (encoder timings on the stored 2400×1800 JPEG plan):

  | Map variant encode | Time | Output |
  | --- | --- | --- |
  | WebP q90 near-lossless (current) | 2,455 ms (4,211 ms inside the API) | 181 kB, larger than the 177 kB source |
  | WebP q90 lossy | 615 ms | 60 kB |
  | WebP q82 lossy | 473 ms | 38 kB |
  | JPEG q85 mozjpeg | 439 ms | 124 kB |

  A clean line-drawn PNG plan takes only 161 ms / 31 kB with the current setting. Photographed or scanned plans are what make it slow.

  Real R2 `GetObject` from this machine (read-only, 10 samples): **185–222 ms typical, 412 ms p90, 1,075 ms max**. Even a cached variant is one R2 GET per view, routed through the API and buffered fully in memory before the first byte is sent. On Slow 4G, the 185 kB plan took 2.9–3.1 s to download.
- **Cause:** `FLOOR_MAP` uses `nearLossless: true` (`leaseting-api/src/core/media/media-registry.ts:36-40`). `MediaController` proxies every view (`src/core/media/media.controller.ts:13-34`). `buildVariant` buffers even cache hits (`media-variant.service.ts:31`). The S3 client sets no request timeout (`src/core/storage/r2-storage.service.ts:14`), so a stalled R2 call would leave "Loading plan…" up indefinitely (not observed, but nothing bounds it).
- **Fix:**
  1. Switch the map variant to lossy WebP q85–90 and bump `VARIANT_REV`.
  2. Return variant URLs on R2's public domain (or a custom CDN domain), or answer with a redirect, so views skip the API.
  3. Stream cache hits instead of buffering them.
  4. Set `requestTimeout` / `connectionTimeout` on the S3 client.
- **Expected gain:** the first encode is 4× faster (2.46 → 0.62 s on this plan) and the plan download 3× smaller (181 → 60 kB, about −2 s of the 3 s download on Slow 4G). Cached views lose one R2 round trip (~200 ms here) plus API time, and the API stops holding images in memory.
- **Risk:** medium.
  - **Behavior:** tap-to-fill tracing reads plan pixels (`modules/properties/plan-trace/`). Near-lossless was likely chosen to keep edges clean, so run the plan-trace spec and a manual trace on lossy output before switching.
  - **Data:** bumping `VARIANT_REV` regenerates every variant on next view (or pre-generate them with Q4's hook). Old derived objects stay in R2 unless deleted.
  - **API contract:** `planImageUrl` / `planThumbUrl` change host. These are used only by the staff client, which treats them as opaque URLs. Residence Care does not call `/media`.

### L2. Collapse the auth bootstrap chain

- **Where:** every full page load (refresh, new tab, deep link, sign-in).
- **Measured:** `GET /users/me` → `GET /auth/organization/list` → `POST /auth/organization/set-active`, strictly sequential, before the route renders or asks for data. On Slow 4G each call took 172–388 ms and the chain ended at 1.07–1.61 s (2.9 s with an empty cache). Locally it ends at ~0.3–0.4 s. The POST writes the session row on every load, and as a non-GET it also wipes the client's 20 s GET cache.
- **Cause:** `AuthService.openSession` → `activateOrganization` → `setActive` (`core/auth/auth.service.ts:123-197`), which calls `set-active` even with a single organization (`:171`).
- **Fix:** have `/users/me` return the session's active organization id plus the organization list (additive fields), and skip `set-active` when the session already has the right organization. That leaves one round trip.
- **Expected gain:** −2 sequential round trips per full load, about 0.4–0.6 s on Slow 4G and ~40–140 ms locally, plus one less session write per load.
- **Risk:** medium. This is the auth path: Google sign-in with an invitation chooses a different organization (`:172-184`), and the "wrong app" sign-out path must keep working.
- **API contract:** `/users/me` gains fields. Residence Care parses it with a non-strict `z.object` (`leaseting-residence-care/src/lib/schemas.ts:218`), so extra fields are dropped safely. The client must still handle the old response, because it deploys before the API.

### L6. One dashboard summary endpoint

- **Where:** Dashboard, which is also the landing page after sign-in.
- **Measured:** after the auth chain, the dashboard sends 8 data calls at once. Warm, those 8 take **124 ms** in parallel vs 162 ms sequentially (1×), and 163 vs 215 ms at 20×. Parallelism buys only 23 % because each call pays the fixed per-request cost (see L3). To draw cards it pulls 50 unpaid bills (14.3 kB, **39.6 kB at 20×**), 50 active leases and 50 properties. On Slow 4G, sign-in → dashboard data took 3.0 s.
- **Cause:** `modules/home` composes the page from list endpoints.
- **Fix:** add `GET /dashboard/summary` returning the counts and the few rows the cards show, computed in SQL. Keep the existing endpoints.
- **Expected gain:** 8 requests become 1, removing 7 × (4 auth queries + request CPU). The payload becomes constant instead of growing with unpaid bills.
- **Risk:** medium. This is a new additive endpoint, so there is no change for Residence Care. The client needs a fallback until the API deploys.

### L3. Cut the per-request database overhead

- **Where:** every tenant-scoped API request (staff and Residence Care portal).
- **Measured:**
  - Warm floor: `GET /payment-submissions/pending-count` costs **8 queries and ~12 ms** for one `COUNT`. List endpoints cost 14–31 queries. Calendar events alone issues six relation queries with `IN (NULL)` (empty id lists).
  - During the dashboard burst the API's main thread was **95 % busy**. Prisma's JS and WASM query compiler took ~32 % of CPU (~36 % excluding profiler overhead), then pg (~7 %), Better Auth (~6 %) and Nest (~3 %).
  - Micro-benchmark with the API's own Prisma client, as `app_user` with RLS on, six reads: **18.2 ms and 16.9 ms of Node CPU** with the current wrapper, vs **10.0 ms and 8.1 ms CPU** in one transaction.
- **Cause:** `withTenantContext` wraps *every* Prisma operation in its own `$transaction([set_config, query])` (`leaseting-api/src/core/database/tenant-context.ts:14-27`). That is four statements (BEGIN, set_config, query, COMMIT) and a full Prisma batch round per call. Better Auth re-reads session and user from the DB on every request, because no session cookie cache is configured (`src/core/auth/auth.ts`).
- **Fix:**
  1. Run each request's tenant reads in one transaction that sets `app.current_org_id` once, or batch a handler's reads into one `$transaction([...])`.
  2. Optionally enable Better Auth `session.cookieCache` with a short `maxAge`.
- **Expected gain:** about half the Prisma CPU per request, roughly 15–20 % less API CPU overall (estimate from the profile shares). Under concurrent use that means shorter bursts like the dashboard's and more headroom per container. A one-user, warm request saves ~5–8 ms.
- **Risk:** high.
  - **Behavior and data:** tenant isolation depends on this code, and an interactive transaction holds a pool connection for the whole handler. Re-check pool size (pg default 10, plus a separate pool for Better Auth in `src/core/database/prisma.client.ts`) and run the RLS spec plus a cross-tenant probe as `app_user`.
  - **Residence Care:** cookie cache delays session revocation and bans by up to `maxAge` for staff *and* Residence Care sessions. That is a behavior change to approve explicitly.
  - No response shape changes.

### L4. Aggregate reports in SQL

- **Where:** Reports → Parking revenue and Delinquency (other reports follow the same pattern but grew ≤1.8×).
- **Measured** (1× → 20× data, warm p50): parking revenue **44 → 378 ms** (5,960 sessions materialized with four relations for a 17.5 kB response); delinquency **26 → 83 ms**; A/R aging summary 25 → 43 ms; revenue by resident 21 → 36 ms with its payload going 4.8 → 58 kB. The same parking query takes **2.2 ms** in Postgres (`EXPLAIN ANALYZE`, sequential scan over 12.8k rows). The time is Prisma building row objects plus the JS aggregation.
- **Cause:** `ParkingReportsService.getRevenue` loads every paid exit in the window with `exitShift`, `exitAttendant`, `vehicleType` and `terminal.property`, then aggregates in `buildParkingRevenueReport` (`leaseting-api/src/modules/reports/parking-reports.service.ts:38-63`). Delinquency loads all bills in the window (`src/modules/reports/delinquency.service.ts:63`).
- **Fix:** compute the totals and groupings with `groupBy` / `$queryRaw` (inside the tenant transaction) and join names for the few grouped keys only.
- **Expected gain:** these reports stay flat as volume grows instead of scaling with row count. At 20×, parking revenue should come down from 378 ms toward the ~40 ms floor (estimate).
- **Risk:** medium. Report totals must match exactly. Prove it with a before/after diff of normalized responses against the same seeded data. No contract change.

### L5. Compact calendar events

- **Where:** Calendar (month view).
- **Measured:** `GET /calendar/events` for one month: **8.7 kB → 152 kB** at 20× bills, 37 → 55 ms. It runs 30 queries, including six empty `IN (NULL)` lookups. The page also carries 415 kB raw of FullCalendar and Preact, which is inherent to the library.
- **Cause:** every lease, bill and onboarding event in the range is returned individually with resident, unit and property names (`leaseting-api/src/modules/calendar/calendar.service.ts:92-130`).
- **Fix:** return per-day, per-type counts for month view, and load the individual events for a day or week on demand. Skip relation lookups when the id list is empty.
- **Expected gain:** a month payload that stays constant with portfolio size, and less JSON for FullCalendar to render.
- **Risk:** medium. This is a contract change for a staff-only endpoint (Residence Care does not call it). Ship it as a new parameter or endpoint, because the client deploys before the API.

### L7. Initial bundle over budget

- **Where:** first load of any page, `/login` included.
- **Measured:** 775.9 kB raw / 177.5 kB transfer (Angular's own numbers) against the 700 kB warning budget (`angular.json:53`). Initial JS is PrimeNG 158 kB, Angular core 147 kB, the `@primeuix/themes` Aura preset 106 kB, router 81 kB and common 53 kB. Cold `/login` on Slow 4G: FCP **3.6 s**, 30 script files. After sign-in, deep links load 65–108 script files.
- **Cause:** `app.ts` imports PrimeNG `Toast` and `ConfirmDialog` at the root, and `providePrimeNG` registers the full Aura preset.
- **Fix:** move `Toast` and `ConfirmDialog` into `main-layout` (the signed-in shell) and measure the result. Trimming the preset to the components you use is possible but riskier.
- **Expected gain:** not verified. This needs a build to quantify, which is why it ranks last.
- **Risk:** low–medium. Any toast shown on the login page would need its own host.

## Behavior, data and contract flags

| Fix | Changes behavior | Changes data | Changes API contract | Residence Care |
| --- | --- | --- | --- | --- |
| Q4 eager variants | — | R2 variants written at upload | — | not affected |
| Q6 single membership lookup | rejection path for deactivated app-only members, unless status semantics are preserved | — | — | runs on its requests |
| Q7 badge interval | badges lag up to the interval | — | — | not affected |
| L1 encoder and CDN | plan pixel quality; tap-to-fill must be re-checked | `VARIANT_REV` bump regenerates variants | `planImageUrl` / `planThumbUrl` host | does not use `/media` |
| L2 auth chain | org selection path | one less session write per load | `/users/me` gains fields | parses `/users/me`; non-strict schema, safe |
| L3 RLS transaction | tenant isolation path; connections held per request | — | — | all portal requests go through it |
| L3 cookie cache | revocation and bans delayed by `maxAge` | — | — | **affected** |
| L4 SQL reports | totals must match | — | — | not affected |
| L5 calendar | — | — | staff endpoint shape | not affected |
| L6 dashboard summary | — | — | new endpoint (additive) | not affected |

The client deploys to Vercel on merge, but the API deploys manually. Any client change that reads new API fields (L2, L5, L6) needs a fallback for the old response until the API is deployed.

## Measured and fine

Don't spend time here:

- **Postgres:** every measured query ran in under 3 ms, including at 20× data. Sequential scans on `parking_sessions` (12.8k rows) took 2.2–2.5 ms, so no index is justified by measurement yet.
- **N+1:** none found. Prisma batches relations into `IN (...)` lookups, so query counts per endpoint are constant with data size.
- **Pool wait:** under 1 ms in every warm request. The first requests after boot showed medians up to 246 ms of pool wait (plus Prisma's one-time query compilation), which matters only right after a deploy.
- **Client cache:** in-app revisits within 20 s render in 66–196 ms locally with 0–3 API calls.
- **Sign-in POST:** 268–309 ms, password hashing. This is inherent.
- **Floor plan from a line drawing:** 161 ms encode, 31 kB. Only photographed plans hit the slow path.
- **Response sizes:** apart from the calendar, revenue-by-resident and the dashboard's 50-row lists noted above, responses stay under 45 kB at 20×.

## Appendix: raw numbers

### Route JavaScript beyond the shell (production build)

The shell is the initial chunks (657 kB raw / 181 kB gzip of JS) plus `main-layout` (130 kB / 44 kB).

| Route | Raw | Gzip | Largest parts |
| --- | --- | --- | --- |
| Property detail | 916 kB | 258 kB | PrimeNG 232, Konva 180, FilePond 182, page 145 |
| Bills | 505 kB | 139 kB | PrimeNG 254, page 82 |
| Properties list | 466 kB | 133 kB | PrimeNG 146, FilePond 182 |
| Calendar | 415 kB | 116 kB | FullCalendar 185, PrimeNG 110, Preact 17 |
| Reports (delinquency) | 338 kB | 87 kB | PrimeNG 196 |
| Tenants list | 287 kB | 88 kB | FilePond 182 |
| Work Orders | 215 kB | 58 kB | PrimeNG 110 |
| Dashboard | 85 kB | 24 kB | forms 48 |
| Leases list | 71 kB | 23 kB | PrimeNG 37 |

### Page loads (data ready, ms)

Local is unthrottled. Slow 4G is 150 ms RTT, 1.6 Mbps and 4× CPU.

| Page | Local deep link | Slow 4G deep link | Slow 4G FCP | Slow 4G first in-app visit |
| --- | --- | --- | --- | --- |
| Dashboard | 1,276 | 2,142 | 1,948 | sign-in → data 3,010 |
| Calendar | 898 | 2,649 | 2,396 | 3,269 |
| Properties | 607 | 1,619 | 1,480 | 1,718 |
| Property detail (Brickstone) | 958 | **6,969** (empty cache **10,208**) | 3,008 (6,160) | — |
| Tenants | 1,037 | 2,313 | 2,136 | 1,050 |
| Leases | 598 | 1,972 | 1,732 | 930 |
| Bills | 685 | 3,505 | 3,376 | 2,511 |
| Statements | 561 | 2,422 | 2,316 | 567 |
| Payment submissions | 595 | 1,664 | 1,564 | 534 |
| Work Orders | 582 | 2,282 | 2,116 | 742 |
| Parking Overview | 718 | 2,227 | 1,824 | 1,674 |
| Reports / revenue by resident | 781 | 4,660 | 4,512 | — |
| Reports / parking revenue | 781 | 4,677 | 4,596 | — |
| Settings / Users | 624 | 3,246 | 3,080 | — |

### API, warm sequential p50 (1× seeded data)

Most endpoints run 12–26 ms with 8–24 queries. `/users/me` takes 8.7 ms (4 queries). The heaviest are parking revenue (44 ms, 31 queries), calendar events (37 ms, 30), parking activity (30 ms, 14), resident risk (30 ms, 30) and members (29 ms, 19).
