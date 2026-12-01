# Game changes (`/api/changes`)

The Tavern Cook Book is a *change source* for STL Workshop. A teammate proposes a change to the game from the Cook Book (a new item icon, a new item name or description). The request waits here until an admin accepts or declines it. STL Workshop's **Project Inbox** lists the same requests, and Workshop is the only thing that ever writes an accepted change into the game project. The Cook Book backend is the single store of requests and their states, so the Cook Book's own page and Workshop always show the same thing.

This is the source side of the change source contract, `stl.change-source/1`. The contract (project declaration, data shapes, Workshop's behaviour) belongs to the STL Engine repository, where the Project Inbox guide `docs/project-inbox.md` is its canonical copy once the Workshop side is built (it did not exist yet when this page was written). This page describes what this backend does.

Status: the backend, its tests and the database migration are in the repository. **The migration has not been applied to any Supabase project**, so in production the API answers `503 {"ok":false,"error":"Game changes are not set up yet."}` until it is. `action=info` works without it.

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

## API

Base: `/api/changes`. JSON in and out, except `action=blob`. Errors are `{"ok": false, "error": "<sentence>"}` with 400, 401, 403, 404, 409, 413 or 503. `project` must be one of the configured projects (404 otherwise).

| Call | Who | Answer |
|---|---|---|
| `GET ?action=info` | member | `{ok, format: "stl.change-source/1", source: {id, name}, user: {email, name, role, accountId}, projects: ["tales-of-the-tavern"]}` |
| `GET ?action=list&project=P&state=pending,accepted&limit=200` | member | `{ok, requests}`, newest `createdAt` first. `state` optional (all). `limit` 1 to 500, default 200. |
| `GET ?action=get&project=P&id=ID` | member | `{ok, request}` or 404 |
| `GET ?action=blob&project=P&sha256=H` | member | The file's bytes. `Content-Type` = stored type, `ETag: "H"`, `Cache-Control: private, max-age=31536000, immutable`. `If-None-Match` gets `304`. |
| `GET ?action=catalogue&project=P` | member | `{ok, catalogue}` (`null` when none is published) |
| `POST {action:"blob.put", project, sha256, mediaType, base64}` | may edit | `{ok, sha256, bytes, existed}`. The server recomputes the hash (400 on mismatch). Over 3 MB decoded: 413. |
| `POST {action:"blob.has", project, sha256: [..]}` | member | `{ok, missing: [..]}` (up to 500 hashes) |
| `POST {action:"propose", project, request: {title, summary, origin, subject, changes}}` | may edit | `{ok, request, superseded: [ids]}` |
| `POST {action:"withdraw", project, id, ifRevision}` | author or admin | `{ok, request}` |
| `POST {action:"decide", project, id, decision, note?, force?, via, ifRevision}` | admin | `{ok, request}` |
| `POST {action:"applied", project, id, result, detail?, backup?, ifRevision}` | admin | `{ok, request}` |
| `POST {action:"catalogue.put", project, catalogue}` | admin | `{ok, publishedAt}` |

### What `propose` checks

- The project is known; 1 to 8 changes; no file or document twice in one request.
- `title` 1 to 160 characters, `summary` up to 2000.
- Paths are relative to the project with forward slashes: no `..` or `.` steps, no leading `/`, no `\`, no `:` (so no drive letters), no empty or dot-ending names, no `* ? < > " |`, at most 400 characters, and no folder called `.stl`, `.git`, `node_modules` or `Builds` anywhere in the path (any letter case).
- `file` changes: `sha256` is 64 hex characters, the file was uploaded with `blob.put` first, and `bytes` and `mediaType` equal the stored file. `baseSha256` is a hash or `null` (new file).
- `json-fields` changes: `set` has at least one field; values are text up to 4000 characters, numbers or true/false. `base` may also hold `null`.
- When a catalogue is stored, each change must fit the target it names: same kind, path matches the target's `match` (`*` stays inside one folder, `**` crosses folders and `**/` may match no folder), `set` only names listed `fields`, the file is the target's `mediaType`, no larger than `maxBytes`, and for a target with `image` a PNG no larger than `maxWidth` x `maxHeight` (read from the PNG header). Without a catalogue only the checks above apply. Workshop checks every change again against the project's own declaration, which wins.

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

It is prepared only. To turn game changes on in production, run it in the Supabase SQL editor (or through Supabase migrations) for the project the Cook Book uses; the backend looks for the tables on every request, so no new deployment should be needed. This has not been tried against a real project yet.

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

- `tests/change-requests.test.ts` (local folder store): the full lifecycle (propose, supersede, accept, applied; conflict, forced accept, applied; decline; withdraw by the author, an admin and someone else), stale and simultaneous revisions, each role, path traversal and bad hashes, the hash check and size limit on uploads, the raw file answer, the catalogue and target matching including `*` against `**`, account links, the state table, the 503 answers and the store choice.
- `tests/change-store-supabase.test.ts`: the same handler on the Supabase store against an in-memory stand-in for PostgREST: the conditional update, losing a race, and the missing-table answer.

Not covered by a test: the Supabase store against a real Supabase project, and the Vercel function wrapper `api/changes.ts` (checked by hand on loopback).
