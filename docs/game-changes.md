# Game changes (`/api/changes`)

The Tavern Cook Book is a *change source* for STL Workshop. A teammate proposes a change to the game from the Cook Book (a new item icon, a new item name or description, a sprite sheet for a clip of an animation set). The request waits here until an admin accepts or declines it. STL Workshop's **Project Inbox** lists the same requests, and Workshop is the only thing that ever writes an accepted change into the game project. The Cook Book backend is the single store of requests and their states, so the Cook Book's own page and Workshop always show the same thing.

This is the source side of the change source contract, `stl.change-source/1`. The contract (project declaration, data shapes, Workshop's behaviour) belongs to the STL Engine repository, where the Project Inbox guide `docs/project-inbox.md` is its canonical copy once the Workshop side is built (it did not exist yet when this page was written). This page describes what this backend does.

Status (December 1, 2026): the backend is deployed to production (`main`, merged as pull request 2) and its four tables exist on the shared studio project (`supabase/shared-studio/20261201000000_tavern_change_requests.tavern-schema.sql`, run in the Supabase SQL editor the same day). Every action needs a signed-in team member; without one the answer is `401`. A backend whose tables are missing answers `503 {"ok":false,"error":"Game changes are not set up yet."}`. Not yet done on production: a change proposed, decided and applied by real signed-in people.

## Who may do what

Roles are the Cook Book's own, resolved on the server from the team settings (see "Backend access" in `docs/stl-workshop-integration.md`). Sign in with the Cook Book session cookie or `Authorization: Bearer <session token>` (a desktop token from `POST /api/session?mode=desktop` or its query-less twin `POST /api/workshop-session`, or a Google credential).

| | Viewer | Freelancer, Editor | Admin |
|---|---|---|---|
| See requests, files, the catalogue | yes | yes | yes |
| Upload a file, propose a change | no | yes | yes |
| Withdraw a pending request | no | their own | any |
| Accept, decline, report applied, publish the catalogue | no | no | yes |

Not signed in: `401`. Signed in but not on the team: `403`. Role too low: `403`.

## States

```
propose            -> pending      an older pending request for the same file or document becomes superseded
decide accept      pending | conflicted -> accepted
decide decline     pending | accepted | conflicted -> declined
withdraw           pending -> withdrawn
applied "applied"      accepted -> applied
applied "conflicted"   accepted -> conflicted
```

`applied`, `declined`, `superseded` and `withdrawn` are final. Every change of state adds 1 to `revision`, sets `updatedAt` and appends `{at, by: {email, name}, event, note}` to `history` (`event` is `proposed`, `superseded`, `accepted`, `declined`, `withdrawn`, `applied` or `conflicted`). A state change that is not allowed from the current state, or that carries an `ifRevision` that is no longer current, is answered `409 {ok:false, error, request}` with the current request, and nothing is written. The stores make the write conditional on the revision, so two decisions at the same moment cannot both win.

Of the pending requests for one file or document only the newest stays pending. "Newest" is the later `createdAt`, and for two made in the same millisecond the higher `id`. A proposal replaces the older ones it finds, and when it finds a newer one already pending (two proposals at the same moment, or a store that answered the other call first) it becomes `superseded` itself: the answer then carries `request.state: "superseded"`. Two proposals for the same file at the same moment therefore always leave exactly one pending, never none.

## API

Base: `/api/changes`. JSON in and out, except `action=blob`. Errors are `{"ok": false, "error": "<sentence>"}` with 400, 401, 403, 404, 409, 413, 415 or 503. `project` must be one of the configured projects (404 otherwise).

Every `POST` must be `Content-Type: application/json` (anything else, a form or `text/plain` included, is `415`), and when the call carries an `Origin` header it must be the Cook Book's own origin or one of the exact allowed origins (`403` otherwise). A caller that sends no `Origin`, like STL Workshop, is judged by its sign-in alone. The rule is the same on every Cook Book route that changes something; see `docs/stl-workshop-integration.md`, "Backend access".

| Call | Who | Answer |
|---|---|---|
| `GET ?action=info` | member | `{ok, format: "stl.change-source/1", source: {id, name}, user: {email, name, role, accountId}, projects: ["tales-of-the-tavern"]}` |
| `GET ?action=list&project=P&state=pending,accepted&limit=200` | member | `{ok, requests}`, newest `createdAt` first. `state` optional (all). `limit` 1 to 500, default 200. |
| `GET ?action=get&project=P&id=ID` | member | `{ok, request}` or 404 |
| `GET ?action=blob&project=P&sha256=H` | member | The file's bytes. `Content-Type` = stored type, `ETag: "H"`, `Cache-Control: private, no-cache`: a browser may keep its copy but asks again before every reuse, so sign-in and membership are checked each time. `If-None-Match: "H"` gets `304` only for a signed-in member and a file that is stored (otherwise 401, 403 or 404 as usual). |
| `GET ?action=catalogue&project=P` | member | `{ok, catalogue}` (`null` when none is published) |
| `POST {action:"blob.put", project, sha256, mediaType, base64}` | may edit | `{ok, sha256, bytes, existed}`. The server recomputes the hash (400 on mismatch). Over 3 MB decoded: 413. |
| `POST {action:"blob.has", project, sha256: [..]}` | member | `{ok, missing: [..]}` (up to 500 hashes) |
| `POST {action:"propose", project, request: {title, summary, origin, subject, changes}}` | may edit | `{ok, request, superseded: [ids]}`. `409` until a catalogue is published. `413` when `changes` is over 64 KB. |
| `POST {action:"withdraw", project, id, ifRevision}` | author or admin | `{ok, request}` |
| `POST {action:"decide", project, id, decision, note?, force?, via, ifRevision}` | admin | `{ok, request}` |
| `POST {action:"applied", project, id, result, detail?, backup?, ifRevision}` | admin | `{ok, request}` |
| `POST {action:"catalogue.put", project, catalogue}` | admin | `{ok, publishedAt}` |

The library and art requests ([below](#sprite-sheets-art-requests-and-the-library)) add more calls; `info` lists them as `features: ["assets", "art-requests"]`.

### What `propose` checks

- The project is known; 1 to 8 changes; no file or document twice in one request. The `changes` as JSON are at most 64 KB (`413` otherwise): files travel as blobs, so this only bounds text.
- A catalogue is published for the project. Until Workshop has published one, `propose` is refused with `409` "The game's item list hasn't been published from STL Workshop yet." (uploading with `blob.put` still works).
- `title` 1 to 160 characters, `summary` up to 2000.
- Paths are relative to the project with forward slashes: no `..` or `.` steps, no leading `/`, no `\`, no `:` (so no drive letters), no empty or dot-ending names, at most 400 characters, and no folder called `.stl`, `.git`, `node_modules` or `Builds` anywhere in the path (any letter case). Every folder and file name is made of `A-Z a-z 0-9`, space and `_ . ( ) + -` only: no `~`, no `* ? < > " |`, and nothing outside plain ASCII (so no characters that only look like a dot or a slash). No name is a Windows device name (`CON`, `PRN`, `AUX`, `NUL`, `COM1` to `COM9`, `LPT1` to `LPT9`, any letter case, with or without an extension), and none is `stl.project.json`, at any depth. The app applies the same rule (`isSafeProjectPath` in `src/utils/gameChanges.ts`) and offers no change for a path the server would refuse. Target patterns in a catalogue keep the wider rule.
- `file` changes: `sha256` is 64 hex characters, the file was uploaded with `blob.put` first, and `bytes` and `mediaType` equal the stored file. `baseSha256` is a hash or `null` (new file).
- `json-fields` changes: `set` has at least one field and at most 16, and so does `base`; values are text up to 4000 characters, numbers or true/false. `base` may also hold `null`. A field name is a letter followed by letters, digits or `_`, 64 characters at most (`^[A-Za-z][A-Za-z0-9_]{0,63}$`), and never `__proto__`, `constructor` or `prototype`.
- Each change must fit the catalogue target it names: same kind, path matches the target's `match` (`*` stays inside one folder, `**` crosses folders and `**/` may match no folder), `set` only names listed `fields`, the file is the target's `mediaType`, no larger than `maxBytes`, and for a target with `image` a PNG no larger than `maxWidth` x `maxHeight` (read from the PNG header). Workshop checks every change again against the project's own declaration, which wins.

The server sets `id` (`cr_` + 27 URL-safe characters), `author` (`name` is the label saved next to the member in Settings, or their email), the times, `state: "pending"` and `revision: 1`.

### Places where the contract left room

- `ifRevision` is optional. Without it the state change applies to the current revision; the state rules still hold.
- A state change that is not allowed from the current state is `409` with the current `request`, the same as a stale `ifRevision`.
- `decide accept` on a `conflicted` request is allowed with or without `force`. `decision.force` is stored as `true` only for an accept of a conflicted request sent with `force: true`; on a pending request `force` is ignored.
- `via` defaults to `"source"`.
- Superseding compares `kind` + path without regard to letter case.
- `origin` and `subject` are stored as `null` when not sent.
- Accepted file types for `blob.put`: `image/png`, `image/jpeg`, `image/webp`, `image/gif`, `application/json`, `text/plain`, `application/octet-stream`. A file sent as `image/png` must be a PNG. Files are answered with `X-Content-Type-Options: nosniff` and a sandboxing `Content-Security-Policy`, so an uploaded file can never run as a page of the Cook Book.
- `catalogue.put` sets `publishedAt` and `publishedBy` itself, keeps `targets` and `entries` as sent (after checking each target's `id`, `kind`, `match` and `fields`), and refuses a catalogue over 3 MB.

## Sprite sheets, art requests and the library

Added December 8, 2026. Three things, on top of the calls above:

- **`sprite-sheet` changes.** A PNG for a clip of an animation set, written by Workshop into the game together with the
  clip's record in the character document. `propose` checks the change against the catalogue's `sprite-sheet`
  target (its `match` and `sets`), the grid (frame size 1 to 8192, columns and rows 1 to 512, frames 1 to
  columns × rows, fps 0.1 to 120) and that the grid fits the picture. A sheet over 3 MB is sent as `parts`: 2 to 11
  blobs of at most 3 MB each, uploaded as `application/octet-stream` (a part is not a PNG on its own) and joined by
  Workshop, which checks the whole file's SHA-256. The total is at most 32 MB.
- **Art requests** (`stl.art-request/1`). STL Workshop makes one (Tools ▸ Project Inbox ▸ Art requests): a title, a
  brief, a due date and up to 200 slots, one per clip to draw, each with the stand-in it replaces. The answer carries
  the link `<origin>/?artRequest=<id>`, the origin being `TAVERN_PUBLIC_URL` or the request's own host. That link opens
  the upload page (`src/components/ArtRequestPage.tsx`): the artist signs in, drops all the sheets on the page (each
  file goes to the clip its name matches, `gwen_idle.png`), checks the grid against a player that animates the frames,
  uploads, and presses **Send to Workshop**. A Google Drive copy goes to `Art Vault / Sprite Sheets / <set>` when the
  box is ticked. Sending makes ordinary `sprite-sheet` change requests, one or more per animation set (at most 8 clips
  each), which wait in Game Changes and in Workshop's Inbox like any other.
- **The library.** `assets` lists every sheet delivered for an art request (`art:<request>:<slot>`) and every sheet
  sent on its own from **Game Changes ▸ Send a sprite sheet to Workshop** (`asset.put`). Workshop's Library tab imports
  one onto a clip the owner chooses.

| Call | Who | Answer |
|---|---|---|
| `GET ?action=assets&project=P` | member | `{ok, assets}`, newest first, at most 2000 |
| `GET ?action=artrequest.list&project=P` | member | `{ok, requests}`, each with its `link` |
| `GET ?action=artrequest.get&project=P&id=ID` | member | `{ok, request, catalogueTargets}` (the ids of the `sprite-sheet` targets the published catalogue lists) |
| `POST {action:"artrequest.put", project, request, ifRevision?}` | editor, admin | `{ok, request, link}` |
| `POST {action:"artrequest.deliver", project, id, slot, delivery, ifRevision?}` | may edit | `{ok, request}`. The sheet (and its parts) must be uploaded first; parts are joined and checked here. |
| `POST {action:"artrequest.undeliver", project, id, slot, ifRevision?}` | the uploader, editor, admin | `{ok, request}`; not once it was sent |
| `POST {action:"artrequest.submit", project, id, slots?}` | may edit | `{ok, request, changeRequests}`, the change requests made. `409` until the catalogue lists the sprite-sheet target. |
| `POST {action:"artrequest.close", project, id, ifRevision?}` | whoever made it, editor, admin | `{ok, request}`. A closed request takes no more uploads. |
| `POST {action:"asset.put", project, asset}` | may edit | `{ok, asset}` |
| `POST {action:"asset.remove", project, id}` | the uploader, editor, admin | `{ok, asset}` |

The artist needs to be on the Cook Book team (a freelancer is enough) to sign in on the link.

**Storage.** Art requests and library entries are JSON documents in the store, not new tables: in Supabase they are
rows of the team sync table (`tavern_sync_documents`) with scope `settings` and key `<collection>:<project>:<id>`
(`art-requests` or `assets`), written conditionally on `payload->>revision`; the settings readers only read the key
`team`, so they never see them. The local folder store keeps `<dir>/<project>/<collection>/<id>.json`.

**The whole exchange, end to end.** `node --import tsx scripts/art-requests-e2e.ts` runs the real handler on a local
HTTP server (folder store, two signed-in people: an admin and a freelancer) against the real STL Workshop inbox
(`../STL Engine/project-system/change-inbox.cjs`) on a copy of Tales of the Tavern in
`D:\Test Runs\Tales of the Tavern\Art-Requests-E2E`. It makes an art request from Workshop, uploads and delivers
sheets as the artist (one of them over 3 MB, in parts), sends them, accepts them in Workshop, checks the files and the
character document, imports a library sheet and undoes it. It writes `results.txt` there (December 8, 2026: 23 checks
pass). The game itself is never written.

## Storage

`server/changeRequests.ts` holds all the rules over a small `ChangeStore` interface. Two stores implement it:

- **Supabase** (`server/changeStoreSupabase.ts`): four tables reached through the backend's own credentials, like team sync. A state change is `PATCH ... ?id=eq.<id>&revision=eq.<n>` with `Prefer: return=representation`; no row back means someone else changed the request first. Files are stored as base64 text in `tavern_change_blobs`, one row per file.
- **Local folder** (`server/changeStoreFile.ts`): JSON files written through a temporary file and a rename. For tests and local development.

Which one is used (`server/changesBackend.ts`):

1. `TAVERN_CHANGES_DIR` is set: that folder.
2. Otherwise, Supabase is configured (the same `SUPABASE_URL` / key as team sync): the Supabase tables.
3. Otherwise, outside production: `.tavern-changes/` in the working directory (ignored by Git).
4. Otherwise: none, and the API answers the 503 above.

Account links (`{accountId, email, name, linkedAt}`, an STL account linked to a team member) are stored by both stores (get, put and delete). They are written and removed through `/api/session` (STL Launcher sign-on, `docs/desktop-app.md`), not through `/api/changes`; `action=info` reports the caller's `accountId` when their session has one.

### The migration

`supabase/migrations/20261201000000_tavern_change_requests.sql` creates `tavern_change_requests`, `tavern_change_blobs`, `tavern_change_catalogues` and `tavern_account_links` in `public`, with row level security enabled and `anon` / `authenticated` revoked, in the same style as the team sync table. It ends with a commented block for the shared studio project (`TAVERN_SUPABASE_SCHEMA=tavern`, role `stl_tavern_backend`, see `docs/shared-supabase.md`).

Production runs on the shared studio project, so the file to run there is `supabase/shared-studio/20261201000000_tavern_change_requests.tavern-schema.sql`: the same four tables in the `tavern` schema with the grants and policies for `stl_tavern_backend`, in one transaction, safe to run again. Keep the two files in step when a table changes.

Production: the shared-studio file was run in the Supabase SQL editor of the shared studio project on December 1, 2026 (by the owner's administrator sign-in; no agent credential on the work PC can create tables there). Read back afterwards: the four tables are in `tavern`, `stl_tavern_backend` has exactly the grants listed in the file, each table has its policy and row level security. The backend looks for the tables on every request, so no deployment was needed: Launcher sign-on, which uses `tavern_account_links` through the same role, changed from `503` to its normal answer at once. The three change tables have not been read or written through the backend by a signed-in member yet.

## Environment variables

| Name | Meaning |
|---|---|
| `TAVERN_CHANGE_PROJECTS` | Comma-separated project ids this Cook Book takes changes for. Default `tales-of-the-tavern`. |
| `TAVERN_CHANGES_DIR` | A folder for the local store. When set it is used instead of Supabase. |
| `TAVERN_ALLOWED_ORIGINS` | Extra exact origins allowed to call `/api/changes` and `/api/sync` from a browser (comma separated). |
| `TAVERN_SESSION_SECRET` | Already required for sessions; also signs desktop session tokens. |

## Local development

`npm run dev` with no Supabase variables keeps game changes in `.tavern-changes/`. With Supabase variables in `.env` and the migration not applied, set `TAVERN_CHANGES_DIR` (for example `TAVERN_CHANGES_DIR=.tavern-changes`) to use the folder instead. Delete the folder to start over.

Team roles still come from the team settings document. With no sync storage configured, only the built-in users (the main admin and the backup account) are known to the server.

## Tests

`npm test` covers this without any network:

- `tests/change-requests.test.ts` (local folder store): the full lifecycle (propose, supersede, accept, applied; conflict, forced accept, applied; decline; withdraw by the author, an admin and someone else), stale and simultaneous revisions, two proposals for the same file at the same moment (a store whose list is held back until both are stored: exactly one stays pending), each role, path traversal, device names, the project file, look-alike characters and bad hashes, field names and the 16-field and 64 KB limits, the refusal while no catalogue is published, the hash check and size limit on uploads, the raw file answer with its cache header and the `304` rules, the catalogue and target matching including `*` against `**`, account links, the state table, the 503 answers and the store choice.
- `tests/request-guard.test.ts`: the origin and content-type rule on its own, through `api/changes.ts` and the other functions, and through the local backend (`server/app.ts`) on a loopback socket.
- `tests/change-store-supabase.test.ts`: the same handler on the Supabase store against an in-memory stand-in for PostgREST: the conditional update, losing a race, and the missing-table answer.
- `tests/art-requests.test.ts`: sprite-sheet proposals (grid, sets, parts), making an art request and its link, delivery including parts and their check, sending (and the refusal until the catalogue lists the target), the library, closing, and the art documents on the Supabase store against the PostgREST stand-in.
- `tests/art-requests-client.test.ts`: the page's helpers: matching file names to clips, guessing a grid, uploading in parts, reading a request, the link, and keeping animation sets apart from items in the catalogue.

Not covered by a test: the Supabase store against a real Supabase project, and `api/changes.ts` running on Vercel itself (the tests call the function with stand-in request and response objects).
