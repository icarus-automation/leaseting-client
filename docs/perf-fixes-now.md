# Performance fixes to do now

Five fixes, ordered by user impact. Each one is low risk and a small change, and none changes the API contract, tenant isolation (RLS), auth, or Residence Care. Evidence and measurements are in [perf-audit.md](./perf-audit.md). Deferred fixes are in [perf-fixes-later.md](./perf-fixes-later.md). Don't pull anything from that file into this work.

## Context

| | Path | Stack |
| --- | --- | --- |
| Client | `C:\Users\Ace\repos\icarus\leaseting-client` | Angular 21, PrimeNG 21, standalone components, signals |
| API | `C:\Users\Ace\repos\icarus\leaseting-api` | NestJS 11, Prisma 7, R2 storage via `@aws-sdk/client-s3` |

Environment notes for this machine:

- `bun run <script>` fails with `bun: unknown error`. Run the binaries through node:
  - client build: `node node_modules/@angular/cli/bin/ng.js build`
  - client tests: `node node_modules/@angular/cli/bin/ng.js test`
  - API tests: `node node_modules/jest/bin/jest.js`
  - API build: `node node_modules/@nestjs/cli/bin/nest.js build`
- Client checks are `ng build` (strictTemplates) and `node scripts/copy-check.mjs`. There is no lint target.
- If the full client test run flakes with 5 s timeouts, pass a runner config with `maxWorkers: 4`.
- Port 8000 may belong to another local project. Run verification servers on another port.
- The API's local `.env` points R2 at the real bucket, so any upload you test writes real objects.

Deploying: Task 2 is API-only. Tasks 1, 3, 4 and 5 are client-only. There's no cross-repo ordering. The client ships to Vercel on merge, and the API deploys manually.

Commit each task on its own.

## Task 1: Resize and convert the Kit and brand images (client)

**Why:** the dashboard downloads 1.95 MB of PNG for images shown at 40–130 px, and every other page downloads ~0.5 MB for a 40 px avatar and a 110 px logo. On Slow 4G the dashboard backdrop took 9.8 s, and the avatar delayed an API response to 2.15 s.

**Files and current state:**

| Asset | Referenced from | Natural size / weight | Rendered |
| --- | --- | --- | --- |
| `public/kit/kit-dashboard-backdrop.png` | `src/app/shared/ui/kit/kit-card.css:11` | 1254×1254, 1,387 kB | 128×130 on the dashboard at 1440 px |
| `public/kit/kit-{neutral,concern,sad,happy,thinking}.png` | `src/app/core/kit/kit.model.ts:19-24` (`KIT_ART`) | 1536×2048, 208–222 kB each | 56×123 in the dashboard Kit card |
| `public/kit/square/kit-head-{neutral,concern,sad,happy,thinking}.png` | `src/app/core/kit/kit.model.ts:28-32` | 2048×2048, 355–384 kB each | 24–64 px (`src/app/shared/ui/kit/kit-head.css` sizes: 1.5rem, 2rem, 2.5rem, 2.75rem, 4rem) |
| `public/brand/leaseting-lockup-on-dark.png` | `src/app/shared/ui/brand-logo/brand-logo.html:3-7` (`ngSrc`, `width="4500" height="1500"`, `priority`) | 4500×1500, 139 kB | 110×37 |

**Change:**

1. For each asset, find every place it renders (grep `KIT_ART`, the head map in `kit.model.ts`, `kit-card.css`, `brand-logo`) and the largest rendered size across desktop and mobile widths. Export a WebP at 2× that size, keeping transparency and aspect ratio. The expected targets are below, but confirm against what you find:
   - backdrop ≈ 256 px
   - poses ≈ 112×246
   - heads 128×128 (2× the 64 px hero size in Kit chat)
   - lockup ≈ 240×80
2. Write the WebP files next to the PNGs with the same base names, and point every reference at the `.webp`.
3. In `brand-logo.html`, set `ngSrc` to the WebP and make `width`/`height` the new intrinsic size. Keep `priority`.
4. Do not delete the PNGs. Removing them is a separate decision, because something outside this repo may link to them. Residence Care bundles its own copy of the lockup (`leaseting-residence-care/src/assets/brand/`) and is not affected.

`sharp` is available for the conversion at `C:/Users/Ace/repos/icarus/leaseting-api/node_modules/sharp`. Use WebP quality 82–90.

**Done when:**
- No referenced Kit or brand image is over ~60 kB.
- The dashboard's total image weight is under 150 kB (it was ~1.95 MB).
- Kit art, the heads at every size, and the logo look sharp on a 2× display and on the dashboard, header, Kit chat and Kit badge panel.
- `ng build` and `copy-check` pass.

## Task 2: Generate floor-plan variants at upload, not on first view (API)

**Why:** this is the Brickstone "Loading plan…". The first view of a newly uploaded plan took 5.8 s locally, even with storage latency removed. Nearly all of it is the map-variant encode that runs inside the first `GET /media/...?v=map`. Once encoded, the same plan shows in ~0.7 s.

**Files:**
- `src/modules/properties/floors.service.ts`: `create` uploads at `:71`, `update` at `:174`. Each deletes the uploaded source if the database write fails (`:86`, `:192`).
- `src/core/media/media-variant.service.ts`: `ensureVariant(sourceKey, spec)`. It already dedupes concurrent builds of the same derived key through `inflight` (`:13-27`).
- `src/core/media/media-registry.ts`: `resolveMediaTarget(key, 'map' | 'thumb')` returns `{ kind: 'variant', spec }` for `floor-plans/` keys.
- `src/core/media/media.module.ts`: provides `MediaVariantService` but does not export it.
- `src/modules/properties/properties.module.ts:12`: imports only `AuditEventsModule`.

**Change:**
1. Export `MediaVariantService` from `MediaModule`, and import `MediaModule` into `PropertiesModule`.
2. Inject `MediaVariantService` into `FloorsService`.
3. In `create` and `update`, only after the database write succeeds and only when a new `planImageKey` was stored, start building both variants without awaiting them:
   - For each of `'map'` and `'thumb'`, resolve the target with `resolveMediaTarget(key, variant)`. When `kind === 'variant'`, call `this.variants.ensureVariant(key, target.spec)`.
   - Attach a `.catch` that logs a warning with the floor id and key. A failure must never fail or slow the upload response.
4. Do nothing when no image was uploaded, or when the plan was removed.
5. Do not change encoder settings, `VARIANT_REV`, media URLs or the response shape. Those are deferred.

**Tests** (`src/modules/properties/floors.service.spec.ts`):
- Mock `MediaVariantService`.
- Assert `ensureVariant` is called for map and thumb with the new key after create and after update with an image.
- Assert it is not called without an image or on plan removal.
- Assert it is not called when the database write throws.
- Assert a rejected `ensureVariant` does not reject the service call.

**Done when:**
- The API build and the floors specs pass.
- Manually: upload a plan, wait ~5 s, then open the floor. The plan appears without a transform: the first `GET /media/...?v=map` returns in tens of milliseconds plus one R2 GET, not seconds.
- The upload response time is unchanged (~1.5 s locally for a 4032×3024 photo).

## Task 3: Lazy-load Konva and FilePond (client)

**Why:** the property detail route loads 916 kB raw / 258 kB gzip of JavaScript beyond the app shell. Konva (180 kB raw) is only needed in map mode, and FilePond (182 kB raw with plugins) only inside form dialogs. On Slow 4G with an empty cache, the property page waited 3.3 s for scripts before its first API call. The Properties and Tenants lists also carry FilePond for dialogs that start closed.

**Files:**
- `src/app/modules/properties/pages/property-detail/property-detail.html:218-228`: `<app-floor-map-editor>` inside `@if (mapMode() && f.planImageUrl)`.
- `src/app/modules/properties/pages/property-detail/property-detail.ts:109`: `readonly mapEditor = viewChild(FloorMapEditor);`, used by undo, redo, reset, points and tapToFill at `:126`, `:139`, `:142`, `:229-242`.
- `src/app/modules/properties/components/floor-map-editor/floor-map-editor.ts:16`: `import Konva from 'konva'`.
- `src/app/shared/ui/image-dropzone/image-dropzone.ts:15`: `import * as FilePond from 'filepond'`. It is used inside the property, floor and resident form dialogs.
- Dialog hosts, all bound to a `[visible]` signal:
  - `src/app/modules/properties/properties.html:62` (`drawerVisible`)
  - `property-detail.html:270` (`propertyDrawerVisible`)
  - `property-detail.html:276` (`floorDrawerVisible`)
  - `src/app/modules/residents/residents.html:211` (`drawerVisible`)
  - `src/app/modules/residents/pages/resident-detail/resident-detail.html:379` (`drawerVisible`)

**Change:**
1. Wrap `<app-floor-map-editor>` in `@defer (on immediate)` inside the existing `@if`, with `@placeholder` / `@loading` using `<app-skeleton variant="panel" />` to avoid layout shift.
2. **Gotcha:** `@defer` only lazy-loads a component that isn't referenced as a value anywhere else in the file. `viewChild(FloorMapEditor)` is a value reference, so Konva would stay eager. Change it to a template-ref locator: add `#mapEditor` on the element and use `viewChild<FloorMapEditor>('mapEditor')`. The generic is type-only. Keep the normal import and the `imports: [...]` entry, which the compiler handles for defer blocks.
3. Wrap each dialog host above in `@defer (when <visibleSignal>())`. Confirm the page's `.ts` doesn't reference the dialog class as a value (today they appear only in `imports` arrays). Once loaded, a defer block stays rendered, so close and reopen behave as today.
4. Leave the global FilePond CSS in `angular.json` as is.

**Done when:**
- `ng build --configuration production` passes. In its lazy chunk table, the `property-detail` entry chunk drops from ~320 kB to ~140 kB raw, and Konva appears in its own lazy chunk.
- In the browser network panel:
  - `/properties/:id` doesn't load the Konva chunk until "Map units" is clicked.
  - `/properties`, `/residents`, `/residents/:id` and `/properties/:id` don't load the FilePond chunk until a form dialog opens.
- Map mode still works end to end: pick a unit, draw, undo, redo, reset, tap-to-fill, save. The toolbar buttons that read `mapEditor()` still respond.
- Each dialog opens for create and for edit with its values, and image upload works. Upload flows can't be driven through a Playwright request route: point `environment.ts` at the API directly for that check, and revert it afterwards.
- Existing specs pass.

**Expected gain:** about −120 kB gzip on property detail, and about −68 kB gzip on the Properties and Tenants lists.

## Task 4: Start the plan download early, and download it once (client)

**Why:** the property page runs `GET /properties/:id` → `GET /floors/:id` → plan image strictly in sequence. On Slow 4G the floor call alone took ~0.8 s before the image could start. Entering map mode also downloads the same plan a second time, because the viewer loads it without CORS and the editor with CORS.

**Files:**
- `src/app/modules/properties/pages/property-detail/property-detail.ts`: `loadProperty` (`:158`) picks a floor and calls `selectFloor` (`:173`, defined at `:186`), which calls `loadFloor` (`:381`). The property response already carries each floor's `planImageUrl` (`src/app/core/models/property.types.ts:46`).
- `src/app/modules/properties/components/plan-load-frame/plan-load-frame.ts`: the constructor effect calls `this.load.start(url)` with no options, and the `<img>` at `:33` has no `crossorigin`.
- `src/app/modules/properties/plan-board-load.ts`: `start(url, { crossOrigin: 'anonymous' })` is already supported.
- `src/app/modules/properties/components/floor-map-editor/floor-map-editor.ts:177`: the editor already loads with `crossOrigin: 'anonymous'`.

**Change:**
1. In `PlanLoadFrame`, load with `{ crossOrigin: 'anonymous' }` **and** add `crossorigin="anonymous"` to the rendered `<img>`. All three loads (viewer preload, viewer `<img>`, editor) must use the same mode, or the browser keeps separate cache entries and downloads twice.
2. In `selectFloor`, before calling `loadFloor`, look up the selected floor in the loaded property's floors. If it has a `planImageUrl`, warm it: create an `Image`, set `crossOrigin = 'anonymous'`, set `src`. It's a cache warm only, so no state or cleanup is needed.

**Gotcha:** CORS-mode image loads fail when the page's origin isn't in the API's `CORS_ALLOWED_ORIGINS`. Production's app origin is allowed (the map editor depends on it today). On an origin that isn't allowed, such as a Vercel preview URL, the viewer would now show "Couldn't load the floor plan." Map mode already fails there today. Check the production and preview origins before shipping, and note it in the PR.

**Done when:**
- In the network panel on `/properties/:id`, the `?v=map` request starts alongside `GET /floors/:id`, not after it.
- Clicking "Map units" makes no new media request.
- The viewer and the editor (including tap-to-fill) still render the plan.
- `ng build` and specs pass.

## Task 5: Share in-flight GETs in the client cache (client)

**Why:** `/settings/users` sends `GET /properties?page=1&limit=50` three times in parallel. The 20 s response cache only stores completed responses, so concurrent identical GETs all reach the API.

**File:** `src/app/core/http/cache.interceptor.ts:42-60`. There is no spec yet.

**Change:**
1. Keep a `Map<string, Observable<HttpEvent<unknown>>>` of pending requests, keyed like the cache (`req.urlWithParams`).
2. On a cache miss, return the pending observable if one exists. Otherwise create `next(req).pipe(tap(store as today), finalize(() => pending.delete(key)), shareReplay({ bufferSize: 1, refCount: false }))`, store it, and return it.
3. Clear the pending map wherever the response cache is cleared, both on non-GET requests and in `clearHttpCache()`. That way a GET issued after a mutation never joins a GET that started before it.
4. Leave `SKIP_CACHE_HEADER` requests unshared, as they are uncached today.

**Tests:** add `src/app/core/http/cache.interceptor.spec.ts` with `HttpTestingController`. Cover:
- Two concurrent identical GETs result in one backend request, and both get the body.
- An error reaches both subscribers, and the next GET goes to the network again.
- A POST in between makes the next GET go to the network.
- A `SKIP_CACHE_HEADER` GET is never shared.

**Done when:**
- The spec passes and `ng build` passes.
- `/settings/users` sends one `GET /properties?page=1&limit=50`.

## Out of scope for this work

Don't change these: `leaseting-api/src/core/database/tenant-context.ts` (RLS), auth guards and Better Auth config, media encoder settings, `VARIANT_REV`, media URL format, API response shapes, or sidebar badge refresh. Each is covered, with its reason, in [perf-fixes-later.md](./perf-fixes-later.md).
