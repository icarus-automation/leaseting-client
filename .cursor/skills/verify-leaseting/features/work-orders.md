# Work Orders

Work Orders is the staff queue for maintenance requests tenants file in Residence Care. Start moves Open to In progress; Resolve moves In progress to Resolved with an optional note and up to 3 completion photos. Staff can cancel an Open or In progress request with a reason, and reopen a Resolved one with a note. Contract: `docs/fe-phase4-api.md` (Work order lifecycle) in the API repo.

## Sub-features

- `work-orders-queue` opens on the Open tab with counts on Open and In progress.
- `work-orders-tabs` switches Open, In progress, Resolved, Cancelled, All.
- `work-orders-detail` opens a request from its title: notes, photos, tenant, unit, property.
- `work-orders-start` moves an Open request to In progress.
- `work-orders-resolve` moves an In progress request to Resolved, with an optional note and recommended completion photos.
- `work-orders-cancel` cancels an Open or In progress request with a required reason.
- `work-orders-reopen` puts a Resolved request back to Open with a required note and optional photos.
- `work-orders-badge` shows the org's Open count beside `Work Orders` in the sidebar, hidden at zero.

## How to get to it (user POV)

- Choose `Work Orders` in `Main navigation` (Operations).
- Open `{origin}/work-orders` or `{origin}/maintenance` (redirects) while signed in.
- Command palette: `Work Orders`.

## Driving it with Cursor browser

Preconditions:

- Doctor `ok: true` and `api.reachable: true`.
- Signed in as staff (owner, admin, or member).
- Seeded org: `bun run db:seed:prod` in the API repo adds two requests on Brickstone: unit 106 `Open`, unit 101 `In progress`.

- **Queue.** Heading `Work Orders`. Group `Request status` has buttons `Open (n)` (pressed), `In progress (n)`, `Resolved`, `All`. Table caption `Maintenance requests, newest first`; columns `Request`, `Tenant`, `Unit`, `Submitted`, `Status`. A property select labelled `Property` shows only when the org has more than one property.
- **Detail.** Choose a request title button. The dialog heading is the title, subheading `Unit {unitNo} · {property}`. It shows the status badge, `Submitted {date}`, `Tenant`, `Unit`, `Property`, `Notes`, and `Photos (n)` when the request has photos (`Photo 1 of n` buttons, `Open full size, opens in a new tab`). Footer `Close` plus `Start` (Open) or `Resolve` (In progress). Open and In progress also offer `Cancel request`; Resolved offers `Reopen`; Cancelled shows no action. Photos read `Before (n)` and `After (n)`; `Activity` lists every step, with earlier rounds.
- **Start.** On an Open request choose `Start`. Toast `Request started`. The dialog closes, `Open (n)` drops by one, `In progress (n)` rises by one. Reopen it from `In progress`: badge `In progress`, `Started by {name}`.
- **Resolve.** An In progress request shows `Completion photos` (`Recommended: attach a photo of the completed fix.`, `Add photos`) and `Note for the tenant (optional)` inline; submit `Resolve`. Toast `Request resolved`. Find it under `Resolved` with `Resolved by {name}` and the note.
- **Cancel.** Choose `Cancel request`, fill `Reason for cancelling`, then `Cancel request` (or `Back`). Toast `Request cancelled`. It moves to the `Cancelled` tab.
- **Reopen.** On a Resolved request choose `Reopen`, fill `What still needs fixing`, optionally add photos, then `Reopen request`. Toast `Request reopened`. The Open row reads `Reopened`.
- **Badge.** With at least one Open request, the sidebar link reads `Work Orders, {n} open` and shows `{n}`. After a Start that empties Open, the number disappears without a reload.
- **Proof.** Save `{evidence}/work-orders-queue.aria.yml` and `.png` on the Open tab, `{evidence}/work-orders-detail.aria.yml` and `.png` with a request open, and a before/after pair for each Start or Resolve that includes the reopened request.

## Gotchas

- Start, Resolve, Cancel, and Reopen are real mutations on the shared org. Cancelled is final. Re-running the API seed puts its sample requests back to Resolved.
- A 409 means someone else moved the request first. The dialog shows the API message and the current status; the queue reloads.
- Photos are private. They load through the session cookie as object URLs, not bare image URLs.
- Tenants file requests; staff cannot create one here. Absence of a create button is correct.
