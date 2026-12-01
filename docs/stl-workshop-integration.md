# The Tavern Cook Book in STL Workshop

STL Workshop hosts this repository's own React app as a development tool. It never redesigns, rebuilds or replaces the Cook Book: everything inside the preview is this source tree's UI. Workshop only adds its toolbar around the view, a local server, network policy and the identity handoff. Workshop-side details: `docs/web-app-host.md` and `docs/tavern-cook-book.md` in the STL Engine repository.

`stl.project.json` registers the project (`editor.webApplication`) and its two modes. `thumbnail.jpg` is the Project Browser picture.

## Two separate modes

| | Workshop Preview (offline) | Launch Live Cookbook |
|---|---|---|
| Source | This checkout through Vite (`dev:client`), hot reload | The same checkout, same Vite |
| Port | 5181 preferred, another free loopback port if busy | 5182 preferred, another free loopback port if busy |
| `/api/*` | Answered locally: `503 {offline:true}` | Proxied to `https://the-tavern-cook-book.vercel.app` |
| Other network | Refused by Workshop's session and by `installOfflineNetworkGuard` | Normal (Google, Drive, Liveblocks, Vercel) |
| Data | Last team snapshot Workshop cached, local offline drafts, or starter data | Current published team database and settings |
| Identity | Local preview user (`workshop-preview@stl-workshop.local`), role from **Preview as** | Your Google account through the browser sign-in below |
| Indicator | “Workshop Offline Preview” badge | “Connected Live Preview” badge |

Neither mode commits, pushes, deploys to Vercel or publishes anything. Live edits are real team edits, saved through the existing team sync exactly like the production site.

## Runtime contract

`src/utils/workshopRuntime.ts` resolves the mode once at startup:

- `VITE_STL_WORKSHOP_MODE` — set by Workshop's Vite runner (`offline` or `live`). Workshop sets it in `process.env`, which outranks local `.env` files.
- `window.stlWorkshopHost` — the Workshop preload bridge (`version: 1`, `mode`, `appId`). It also supplies the mode to compiled builds in installed Workshop.
- Offline wins: if either signal says offline, or the flag has any unrecognized value, the app is offline. Neither signal grants anything; without them (Vercel, Tauri, `npm run dev`) the app is unchanged.

The same file also recognizes the **desktop app's** bridge, `window.stlDesktopHost` (`docs/desktop-app.md`). It is a separate signal from Workshop's and never sets a Workshop mode:

| `resolveShellMode` | When | What changes |
|---|---|---|
| `browser` | No bridge (Vercel, `npm run dev`, the old Tauri wrapper) | Nothing |
| `workshop` | A Workshop mode is set (`offline` or `live`) | As described on this page. The desktop bridge is ignored, so it can never lift the offline preview's limits |
| `desktop` | `window.stlDesktopHost` has the exact expected shape (`readDesktopHost`) and there is no Workshop mode | Google sign-in and reconnect go through the system browser (`signIn()` / `onCredential()`), the STL Launcher's session arrives through `requestSession()` / `onSession()`, sign-out calls `signOut()`. No badge is shown and the Workshop mode stays `standalone` |

Offline mode (`App.tsx`, `remoteDisabled`) skips the secure-session calls, team load/poll/autosave/backup, settings save, realtime room and access refresh, never writes the pending-team-change marker, and loads `loadWorkshopSnapshot()` → `chooseOfflineDatabase()`: a newer snapshot replaces local data only when nothing was edited offline; otherwise drafts stay and the message says so (**Reset offline data** in Workshop clears this preview's browser storage). `src/utils/workshopBoot.ts` is imported first by `main.tsx` and installs the fetch/XHR/WebSocket/EventSource/beacon guard before any other module runs. Google script loading refuses with an explanation.

Live mode caches `sanitizeDatabaseForPersistence(publishedDatabase)` and the team settings (Drive API key removed) through `stlWorkshopHost.cacheSnapshot` a few seconds after the published copy loads. Workshop stores it in its own user data, strips credential-shaped keys again and caps the size.

## Launcher session contract (`src/utils/launcherBridge.ts`, `src/utils/launcherProtocol.ts`)

Messages (unchanged names, backward compatible):

- Request: `{type:"stl-workshop-session-request", appId:"tavern-cook-book"}`, posted to `window.parent` / `window.opener` with each approved origin as `targetOrigin` (no `*`).
- Session: `{type:"stl-workshop-session", appId?, user?:{name?, email, picture?, role?, permissions?}, googleCredential?}`.
- Progress: request `{type:"stl-workshop-progress-request", appId?}` → reply `{type:"stl-workshop-progress", appId:"tavern-cook-book", progress}` to the requesting window and its exact origin.

Accepted only when:

- the origin is exactly listed in `VITE_STL_WORKSHOP_ORIGINS` (comma-separated exact `http(s)` origins; default `https://stl-workshop.vercel.app`), or is this app's own origin;
- the source is `window.parent` or `window.opener` (or this window for same-origin); `null` origins are refused;
- `type` matches and `appId`, when present, is `tavern-cook-book` or legacy `tales-codex`;
- `user` is an object with a valid email and string fields; permissions are at most 32 short strings; non-HTTPS pictures and oversized names are dropped;
- `googleCredential` is JWT-shaped, readable, unexpired and, with a user, for the same email;
- there is an identity (a user or a credential).

The former hostname heuristic (any host containing `stl-workshop`, any loopback port with `?launcher=stl-workshop`) is removed. Roles still go through the existing access system: shared settings override the launcher's role as before, and the backend resolves the role again on every request (see "Backend access" below), so a role in a launcher message never grants anything on the server.

Inside STL Workshop the app is a top-level view, so the same payloads arrive through `stlWorkshopHost.requestSession()` / `onSession()` and are validated by the same function. Production should set `VITE_STL_WORKSHOP_ORIGINS` to the exact web-launcher origins it embeds under.

The desktop app hands over the session the STL Launcher's sign-on created in the same way, through `stlDesktopHost.requestSession()` / `onSession()`: `{type:"stl-workshop-session", appId:"tavern-cook-book", user:{email, name, role}}`, validated by the same function. It carries no `googleCredential`; the session cookie is already in the app window's session (`POST /api/session?mode=signon`, `docs/desktop-app.md`).

## Live sign-in

Google Identity Services only works on registered origins, so the live preview uses the desktop flow: **Sign in with Google in Browser** asks Workshop to open `https://the-tavern-cook-book.vercel.app/?desktopAuth=1&desktopReturn=http://127.0.0.1:<port>/stl-workshop/auth/<nonce>`. After you sign in there (the production page creates its session and checks access first), it returns the credential to Workshop's one-time loopback receiver. Workshop checks issuer, audience, verified email and expiry, then hands the credential to the live view, which completes the existing `completeCredentialSignIn` (secure session cookie through the proxy, settings, access). `desktopReturn` is now restricted to `stl-tavern-cook-book://auth` or that loopback receiver shape (`isAllowedDesktopReturnUrl`); previously any URL was accepted. The desktop app uses the same flow with its own copy of the receiver (`desktop/signin-receiver.cjs`), so its return address has the same shape. **Reconnect Google in Browser** replaces the in-page Google button in the session guard for the same reason.

Private Google Drive thumbnails need a Google sign-in in the browser session that shows them. The live preview has its own isolated session, so they appear only after **Drive images** sign-in in Workshop's toolbar (if Google accepts the embedded sign-in) or for files shared by link.

## Backend access: roles, sessions and CORS

The backend decides access itself; the role a page or a launcher claims is only used for what the page shows.

- **Roles** (`server/teamAccess.ts`): every route resolves the signed-in email to `admin`, `editor`, `freelancer`, `viewer` or "not on the team" from the team settings document (`scope=settings`, key `team`, `accessUsers`), with the same rules as the browser: the main admin is always an admin and the built-in users apply when the document lacks them. The list is cached for about 30 seconds and re-read at once after settings are saved through the backend. An email that is not on the cached list is looked up once more before it is refused, so a member added a moment ago through another server instance is let in on their first call; that extra read happens at most once every 5 seconds, however many strangers ask. A signed-in account that is not on the team gets `403` with a sentence; if the team list cannot be read, the answer is `503` (the main admin still works).
- **`/api/sync`**: `health` is public. Everything else needs a team member: `published` read = any role, `published` save = freelancer, editor or admin, `settings` read = any role, `settings` save = admin, `user` drafts = the member's own email. There is no anonymous read of the published Cook Book any more (the public read-only viewer uses `public/lore-data.json`). A launcher session that carries a `user` but no `googleCredential` therefore has to complete the sign-in before team data loads. A save of `published` may send `ifUpdatedAt` (the `updatedAt` it loaded); if the stored copy has a different one the answer is `409 {error, envelope}` with the current copy and nothing is written. The app does not send it yet.
- **`/api/assistant`, `/api/story-scribe`**: `POST` needs a signed-in member who may edit, checked before anything is sent to OpenAI. The pages call them from the same origin, so the session cookie is the sign-in. The health `GET`s stay public and only say whether a key is configured and which model is used.
- **`/api/liveblocks-auth`**: the room access follows the server-resolved role (viewer = read, others = full). A `role` in the request body is ignored; a non-member gets `403`.
- **`/api/session`**: `GET` and `POST` also answer `role` (`null` = not on the team) and `accessChecked` (false only when the team list could not be read; the sign-in page then falls back to the list saved in the browser). `POST /api/session?mode=desktop` with a Google credential answers `{ok, email, role, token, expiresAt}` and sets no cookie; non-members get `403`. `POST /api/workshop-session` is the same call under an address with no query string; STL Workshop's Project Inbox uses it (`signIn.session` in the game project's `editor.changeSources`), because it only sends a credential to an exact declared address. `GET` also answers `accountId` when the session belongs to a linked STL account. STL Launcher sign-on adds `POST ?mode=signon`, `POST ?mode=link` and `DELETE ?mode=link&accountId=…` (admin only); they are described in `docs/desktop-app.md`.
- **`/api/speechify`**: every action that needs a sign-in (the voice list, narration, saved recordings) is for team members of any role, checked before Speechify is called; before this a verified Google account that was not on the team could use narration. Creating a shared recording stays admin only. `?mode=health` stays public.
- **Session tokens** (`server/authSession.ts`): `Authorization: Bearer` accepts a Google ID token as before, or a desktop session token `tcs1.<payload>.<signature>`. The token is signed with `TAVERN_SESSION_SECRET` like the cookie, lasts 30 days, carries `kind: "desktop"` and optionally a linked STL account id, and is checked without any network call. The cookie may carry the linked STL account id too. A third kind, the account link token `tcl1.<payload>.<signature>` (15 minutes), is only accepted by `POST /api/session?mode=link`. Its signature covers the `tcs1.` prefix, so a cookie value cannot be used as a token or the other way round. Cookies issued before this change still verify. The role is resolved again on every request, so removing someone from the team stops their token working.
- **Calls that change something** (`unsafeRequestProblem` in `server/httpIo.ts`, applied by every function in `api/` and by the local backend in `server/app.ts` before a body is read): every `POST` and `DELETE` on every route follows two rules. (1) When the call carries an `Origin` header it must be the address the call was sent to (the Cook Book's own origin) or one of the exact origins in the CORS list below; any other origin, `null` included, is `403`. A caller that sends no `Origin` is not a browser page (STL Workshop's Project Inbox, the desktop app's own sign-on request, a script) and is judged by its sign-in alone. (2) A body must be `Content-Type: application/json`; a form (`application/x-www-form-urlencoded`, `multipart/form-data`), `text/plain` or a body with no type is `415`, so a form on another site cannot reach a route even where the browser would send the session cookie. A call with no body needs no content type: Google sign-in (`POST /api/session` with only `Authorization`), sign-out (`DELETE /api/session`) and `POST /api/workshop-session` work as before. `GET`, `HEAD` and `OPTIONS` are not affected. Refusals are `{"ok": false, "error": "<sentence>"}`.
- **Session secret** (`server/authSession.ts`): without `TAVERN_SESSION_SECRET` the backend signs sessions with a built-in development secret on a developer's own computer only. In production (`NODE_ENV=production`) and on any Vercel environment (`VERCEL` set, previews included) there are no sessions until the variable is set: `/api/session` answers `503` and no cookie or token verifies.
- **CORS** (`server/cors.ts`, used by `/api/sync` and `/api/changes`): exact origins only. `https://stl-workshop.vercel.app`, `https://the-tavern-cook-book.vercel.app`, loopback (`localhost`, `127.0.0.1`, any port) and the origins listed in `TAVERN_ALLOWED_ORIGINS` (comma separated, e.g. a preview deployment). The former rule that allowed any `*.vercel.app` host containing `stl-workshop` or `the-tavern-cook-book` is removed. No `Access-Control-Allow-Credentials` is sent: cross-origin callers use a Bearer token.

Game change requests for STL Workshop's Project Inbox (`/api/changes`) are described in `docs/game-changes.md`.

## Tests

`npm test` runs `tests/*.test.ts` with Node and tsx: launcher origins/sources/payloads (accepted and rejected), mode resolution (also with the desktop bridge), the offline network guard, snapshot choice and the desktop return allowlist; and the backend without any network: role resolution, each sync scope by role, the publish precondition, session tokens and cookies, the Scribe, Speechify and Liveblocks access checks, the CORS allowlist, the origin and content-type rule for calls that change something (on its own, through each function and through the local backend on a loopback socket), game changes and STL Launcher sign-on. The desktop app's own tests are listed in `docs/desktop-app.md`. `npm run typecheck` and `npm run build` are unchanged.
