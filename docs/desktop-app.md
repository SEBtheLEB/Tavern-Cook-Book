# The Tavern Cook Book desktop app

The desktop app is the Cook Book in its own window, installed and updated through **STL Launcher**. It is an Electron shell (`desktop/`) that shows the same web app the team uses in a browser, from the same address, so the app is never a different version from the backend. It adds two things a browser tab cannot do:

- **Google sign-in through your own browser**, returning to the app by itself.
- **STL Launcher sign-on**: opened from the Launcher, the app signs you in without asking, once your STL account is linked to your Cook Book account.

The STL Workshop development host (Workshop Preview and Launch Live Cookbook) is a separate thing, described in `docs/stl-workshop-integration.md`. Releasing the app to the Launcher is described in `docs/launcher-release.md`.

## Status (December 1, 2026)

Built and checked on this PC only. **Nothing is published and nothing is deployed.**

- The shell, the backend routes and the web app changes are in the repository, with tests.
- A package was built and the packaged app passed the hidden smoke check against a local stand-in.
- **Not done yet, and needed before the app is useful:**
  1. The web app and backend in this repository must be deployed. The app shows the *deployed* web app; the one in production today does not know the app's bridge, so it would show the in-page Google button, which cannot finish inside the app's window.
  2. STL Launcher and the STL account service must offer sign-on: the Launcher has to start the app with the variables below, and `https://stlproductionz.io/api/studio` has to answer `app.signon.exchange`. Neither exists in the Launcher checkout on this PC yet. Until then the app works with its own Google sign-in and never sees a ticket.
  3. `TAVERN_STL_SIGNON_SECRET` must be set for the backend, and the account-link table must exist (the game changes migration, `docs/game-changes.md`). Without them `mode=signon` answers `503` and the app uses its own sign-in.
- Never tried for real: a Google sign-in from the app, the STL Launcher starting the app, the visible window (every test run is hidden), a download's Save dialog, another PC.

## What the window shows

`https://the-tavern-cook-book.vercel.app`, and nothing else. The reasons: the page always matches the backend, the address is the one registered with Google, and the session cookie belongs to that same address.

Only for development and tests, `TAVERN_COOKBOOK_URL` may name a **loopback** address (`http://127.0.0.1:<port>`, `http://localhost:<port>`). Any other value is ignored and a line is logged; the environment cannot point the app at another site.

While it opens, and when the Cook Book cannot be reached, the app shows its own page (`desktop/shell.html`): "Opening…" or "Not connected" with **Retry** (it also retries by itself when the connection returns).

## Signing in with Google

Google sign-in does not work inside an app window, so it happens in your browser:

1. **Sign in with Google in Browser** in the app.
2. The app starts a one-time receiver on `http://127.0.0.1:<free port>/stl-workshop/auth/<random>` and opens `https://the-tavern-cook-book.vercel.app/?desktopAuth=1&desktopReturn=<that address>` in your browser.
3. You sign in there. The page checks you are on the team, then returns the Google credential to the receiver.
4. The app checks the credential (issuer, the Cook Book's Google client, a verified email, not expired) and hands it to its page, which creates the normal Cook Book session with `POST /api/session`, exactly like the website.

The receiver takes the credential from one request on its own unguessable path, only when addressed as `127.0.0.1`. It answers that request with a redirect to `<that address>/done`, which has no credential in it, so the address your browser shows, reloads and keeps in its history is the closing page's and not the one that carried the credential. The closing page ("Signed in to The Tavern Cook Book", or why sign-in was not completed) is shown once; then the receiver closes. It also closes 15 seconds after the credential arrived if the browser never asks for that page, or after ten minutes if nobody comes back at all. The credential is held in memory for that one hand-over and is never written to disk. **Reconnect Google in Browser** (the "secure session paused" dialog) works the same way.

## STL Launcher sign-on

When the Launcher opens the app with sign-on enabled, it sets these environment variables:

| Variable | Meaning |
|---|---|
| `STL_APP_SIGNON_TICKET` | A one-time ticket for the STL account signed in to the Launcher. |
| `STL_APP_SIGNON_EXPIRES_AT` | When it expires (ISO time, or seconds / milliseconds). An expired ticket is not sent. |
| `STL_APP_SIGNON_ISSUER` | Who issued it. Kept for the log only; the backend checks the issuer itself. |
| `STL_APP_ID` | Must be `tavern-cook-book` when present; a ticket for another app is not sent. |
| `STL_APP_CHANNEL` | The release channel. |
| `STL_ACCOUNT_NAME` | The STL account's display name, used in the linking sentence if the backend sends none. |

The app reads them once, as the first thing it does, and deletes all six from its environment so nothing it starts can inherit them. The ticket is kept in memory, never logged and never written to disk.

Before the Cook Book loads, the app posts the ticket to the backend **from the window's own session**, so the session cookie lands where the page will use it:

```
POST /api/session?mode=signon
Content-Type: application/json

{"ticket": "<ticket>"}
```

The backend (`server/stlSignOn.ts`) does not trust the ticket. It exchanges it, server to server:

```
POST https://stlproductionz.io/api/studio            (TAVERN_STL_SIGNON_EXCHANGE_URL)
Authorization: Bearer <TAVERN_STL_SIGNON_SECRET>
Content-Type: application/json

{"action": "app.signon.exchange", "appId": "tavern-cook-book", "ticket": "<ticket>"}
```

and expects the claims `{iss, aud, sub, email, emailVerified, name, picture, channel, iat, exp, jti}`, at the top level or under `claims`. It checks: `aud` is `tavern-cook-book`; `iss` is `TAVERN_STL_SIGNON_ISSUER` (default `https://stlproductionz.io`); `exp` (seconds) is in the future; `iat` is not more than five minutes ahead; `sub` is a UUID. Redirects are refused and the call times out after 8 seconds.

Then it looks up the **account link** for `sub`:

| Situation | Answer |
|---|---|
| Linked, and the linked member is on the team | `200 {"ok":true,"email","role","accessChecked":true,"name","accountId":"<sub>","linked":true}` and the normal session cookie |
| Linked, but that member is no longer on the team | `403 {"ok":false,"error"}`. The link is not re-pointed by itself. |
| Not linked, `emailVerified` and the STL email is a current team member | The link `{accountId, email, name, linkedAt}` is created, then the same `200` as above |
| Not linked, anything else | `200 {"ok":false,"needsLink":true,"account":{"name"},"linkToken":"tcl1.…","linkTokenExpiresAt":"<ISO>"}`, no cookie |
| No ticket, or not ticket shaped | `400` |
| The STL service refused the ticket, or the claims fail a check | `401` |
| More than 12 attempts a minute from one address | `429` |
| The STL service did not answer | `502` |
| `TAVERN_STL_SIGNON_SECRET` not set, no link storage, or the team list could not be read | `503` with a sentence |

On `ok:true` the cookie's payload carries `accountId`, so `GET /api/session` answers `accountId` and `/api/changes?action=info` reports it. The app then tells its page who signed in, through the bridge: `{type:"stl-workshop-session", appId:"tavern-cook-book", user:{email, name, role}}`, checked by the same `validateLauncherSessionPayload` as every launcher session. The role in that message only decides what the page shows; the backend resolves the role again on every request.

**If the sign-on fails for any reason, nothing is shown: the app opens its own sign-in.** A request that could not be sent at all is tried once more.

### Linking an STL account (first time only)

`needsLink` means the Launcher knows who you are but the Cook Book does not know which team member that is. The app keeps the link token in memory (the page never receives it) and shows the normal sign-in screen with one more line:

> Signed in to STL Launcher as *name*. Sign in with Google once to link your Cook Book account.

After that Google sign-in succeeds, the app sends, again from the window's session (which now holds your Cook Book cookie):

```
POST /api/session?mode=link
Content-Type: application/json

{"linkToken": "tcl1.…"}
```

| Situation | Answer |
|---|---|
| Signed in as a team member, token valid | The link is created. `200 {"ok":true,"email","role","accessChecked":true,"name","accountId","linked":true}`, and the cookie is re-issued with `accountId` |
| Token expired, altered or missing | `401` |
| Not signed in | `401` |
| Signed in, not on the team | `403` |
| That STL account is already linked to another member | `409` |

The caller is whoever the request proves it is: the session cookie, a desktop session token (`Bearer tcs1…`, no cookie is set then) or a Google credential. From then on the Launcher signs you straight in.

The link token (`server/authSession.ts`, `createLinkToken`) is `tcl1.<payload>.<signature>`: an HMAC with `TAVERN_SESSION_SECRET` over the `tcl1.` prefix and the payload `{kind:"link", sub, name, expiresAt}`. It lasts 15 minutes, names no Cook Book member, grants nothing by itself, and cannot pass as a session cookie or a session token.

### Removing a link

An admin can remove a link; there is no screen for it:

```
DELETE /api/session?mode=link&accountId=<STL account id>
```

Answer: `200 {"ok":true,"accountId","removed":true|false}`. Admin only (`403` otherwise, `401` when not signed in). The Launcher then asks that account to link again. A session that is already open stays open until it ends or the person signs out. To call it, sign in to the Cook Book as an admin in a browser and run in the page's console:

```js
await (await fetch("/api/session?mode=link&accountId=<id>", { method: "DELETE" })).json()
```

A plain `DELETE /api/session` still only ends your own session.

## The bridge: `window.stlDesktopHost`

`desktop/preload.cjs` gives pages of the Cook Book's own address this frozen object, and gives it to no other page:

```ts
{
  version: 1,
  appId: "tavern-cook-book",
  shell: "electron",
  appVersion: string,                  // package.json version
  requestSession(): Promise<session | null>,
  onSession(cb): () => void,
  signIn(): Promise<{ ok: boolean }>,   // opens the sign-in page in the system browser
  onCredential(cb): () => void,         // the Google credential, once
  signOut(): Promise<{ ok: boolean }>,  // forget the Launcher's session
  accountLink(request?: { complete?: boolean }): Promise<{ pending: boolean, name: string, linked: boolean }>
}
```

`accountLink()` asks whether an STL account is waiting to be linked; `accountLink({complete: true})` makes the link after a Google sign-in. (The argument is an addition to the first sketch of the bridge, which had one call for both.)

In the web app (`src/utils/workshopRuntime.ts`, `desktopShell.ts`, `launcherBridge.ts`):

- `readDesktopHost` accepts only this exact shape. `resolveShellMode` answers `browser`, `workshop` or `desktop`. **A Workshop mode always wins**: inside STL Workshop the desktop bridge is ignored, so it can never lift the offline preview's limits.
- In `desktop` mode the sign-in page and the reconnect dialog use `signIn()` / `onCredential()`, the same path as Workshop's live preview; `listenForLauncherSession` also takes the session from `requestSession()` / `onSession()`; signing out calls `signOut()`.
- The Workshop mode stays `standalone`, so no Workshop badge is shown.
- Without the bridge nothing changes: the website, Workshop's two modes and the old Tauri wrapper behave as before.

## Hardening

- The page runs with context isolation, the Chromium sandbox and no Node integration. Electron has no `remote` module any more and the app adds none. Webviews are refused.
- Its own persistent session (`persist:tavern-cook-book`), separate from everything else on the PC.
- The window may only navigate inside the Cook Book's address. Any other link or `window.open` is refused in the window and opened in your browser instead, HTTPS only; other schemes (`http:`, `file:`, `ms-settings:`, …) are dropped.
- Permissions are refused, except copying to the clipboard and full screen for the Cook Book itself. So the app has no camera, microphone, notifications, location or clipboard reading.
- Downloads always ask where to save.
- One instance: starting it again brings the running window forward.
- DevTools exist only when started with `--devtools`.
- The bridge calls are answered only for the Cook Book's page in the window's main frame.
- The app holds no backend secret. `scripts/package-desktop.cjs` refuses to build if a shell file names one.
- The window title stays "The Tavern Cook Book". Window size and position are remembered in `window-state.json` in the app's data folder (`%APPDATA%\The Tavern Cook Book`).

## Environment variables

The app:

| Variable | Meaning |
|---|---|
| `TAVERN_COOKBOOK_URL` | A loopback address to show instead of production (development and tests only). |
| `TAVERN_COOKBOOK_HIDDEN` | `1`: never show a window, a dialog or a browser (tests). Also `--hidden`. |
| `TAVERN_COOKBOOK_USER_DATA` | Another data folder (tests use a throwaway one). |
| `TAVERN_COOKBOOK_LOG` | `1`: print the app's few log lines in a hidden run too. |
| `TAVERN_COOKBOOK_SMOKE_REPORT` | A file for the smoke check's report. Used only in a hidden run against a loopback address. |
| `STL_APP_SIGNON_*`, `STL_APP_ID`, `STL_APP_CHANNEL`, `STL_ACCOUNT_NAME` | Set by STL Launcher, see above. |

The backend (Vercel project settings; names are in `.env.example`):

| Variable | Meaning |
|---|---|
| `TAVERN_STL_SIGNON_SECRET` | Turns Launcher sign-on on. Shared with the STL account service. Without it `mode=signon` answers `503`. |
| `TAVERN_STL_SIGNON_EXCHANGE_URL` | Where tickets are exchanged. Default `https://stlproductionz.io/api/studio`. Must be HTTPS (loopback HTTP is allowed for a local test service). |
| `TAVERN_STL_SIGNON_ISSUER` | The issuer the claims must name. Default `https://stlproductionz.io`. |
| `TAVERN_SESSION_SECRET` | Already required; also signs link tokens. |

Account links are stored with the game changes (`tavern_account_links`, or the local folder): see "Storage" in `docs/game-changes.md`.

## Run from source

This repository has no Electron of its own. `npm run desktop:electron` starts `desktop/main.cjs` with the Electron of the STL Engine checkout beside it (`../STL Engine`, or `STL_ENGINE_ROOT`, or `TAVERN_COOKBOOK_ELECTRON` for another electron executable).

```powershell
npm.cmd run desktop:electron
```

Against the local web app and backend instead of production:

```powershell
npm.cmd run dev
```

```powershell
$env:TAVERN_COOKBOOK_URL = 'http://127.0.0.1:5173'; npm.cmd run desktop:electron -- --devtools
```

Google only accepts sign-in from registered addresses, so the local page may not be able to finish a Google sign-in.

## Package

```powershell
npm.cmd run desktop:package -- --out "D:\claude-temp\tavern-hub\package"
```

`scripts/package-desktop.cjs` follows STL Architect's `scripts/package.cjs`:

1. Stages exactly what ships: the eight files of `desktop/`, `desktop/icon.ico` (from `src-tauri/icons/icon.ico`) and a generated `package.json` (name, version from this repository's `package.json`, `main: desktop/main.cjs`). No web app files are in the package: the app loads them from the backend.
2. Builds a Windows app with the engine checkout's Electron (33.4.11) and electron-builder: `dir` target, no ASAR, product **The Tavern Cook Book**, bundle id `com.stlproductionz.taverncookbook.app`.
3. Wraps it with the Launcher checkout's `scripts/app-pack.cjs` (`packApplication`): the `stl.app/1` ZIP for app id **`tavern-cook-book`**, channel `stable`, entry `Application/The Tavern Cook Book.exe`, with the Launcher's package policy.

Output, in `<out>/tavern-cook-book-<version>/`: `app/` (the stage), `dist/win-unpacked/`, `The-Tavern-Cook-Book-<version>.zip` and `receipt.json` (size, SHA-256, file count). `<out>` defaults to `Builds/` here (ignored by Git). The script refuses an existing folder for the same version; `--replace` deletes a local build that was never published. `--channel playtest` builds for the other channel. This repository gains no dependency for any of this.

The visible version inside the Cook Book (`src/utils/appVersion.ts`) is separate and unchanged; the package version is `package.json`'s.

## Smoke check

```powershell
npm.cmd run desktop:smoke -- "D:\claude-temp\tavern-hub\package\tavern-cook-book-1.1.0\dist\win-unpacked" --scratch "D:\claude-temp\tavern-hub\smoke"
```

`scripts/smoke-desktop.cjs` starts the **packaged** exe four times, hidden and off-screen, each with a throwaway data folder, against a stand-in for the backend on a loopback port. Nothing leaves the PC.

| Start | What it proves |
|---|---|
| `signed-in` | The fake ticket is posted to `/api/session?mode=signon` exactly once, before the page loads; the session cookie reaches the window's page request; the page gets the session through the bridge; no Launcher variable is left in the app's environment; the ticket is in no output, report or file of the data folder. |
| `needs-link` | The bridge reports the waiting account; the link token reaches neither the page nor any output. |
| `no-ticket` | Nothing is posted; the page gets no session. |
| `unreachable` | With nothing answering, the sign-on fails silently and the app shows its own "Not connected" page with Retry, which has no script and no bridge. |

Every start that loads the page also checks: the stand-in page loaded, `window.stlDesktopHost` exists, is version 1 and frozen, the page has no Node access and no Workshop bridge, `window.open` and navigating to another site are refused, only HTTPS addresses would be handed to the browser, the window was never visible, the app quit by itself and left no process. The app writes what it saw to a report file (`desktop/smoke-report.cjs`, loaded only in a hidden run against a loopback address) and quits.

## Tests

`npm test`, no network:

- `tests/stl-signon.test.ts`: the ticket exchange (accepted, wrong audience, expired, wrong issuer, not configured, the service down or refusing), linking (a verified team email is linked at once, `needsLink` otherwise, the link token's round trip, alteration and expiry, `mode=link` needing a signed-in team member, an account already linked to someone else, an admin removing a link), the session carrying `accountId`, and the rate limit.
- `tests/desktop-shell.test.ts`: the shell's own rules with plain Node: which address is shown, where the window may go, what may be opened in the browser, the Launcher's variables being removed, and the loopback receiver (one credential request, its own path, the redirect to the credential-free closing page, the credential checks, the time-outs).
- `tests/desktop-runtime.test.ts`: how the web app tells a browser, STL Workshop and the desktop app apart.
- `tests/speechify-access.test.ts`: narration is for team members.

## Known limits

- **Google Drive inside the app.** Connecting Google Drive (the Drive picker, uploads, creating Drive folders: `src/utils/googlePicker.ts`) asks Google for permission in a pop-up window. The app refuses pop-ups and opens them in your browser, where that request cannot report back to the app. So these Drive actions do not complete in the desktop app today; use the website for them. Fixing it needs a decision: either let the app open Google's own permission window (`accounts.google.com` only), or move Drive permission to the browser hand-over that sign-in uses.
- **Private Drive thumbnails** need a Google sign-in in the session that shows them. The app's session has none (Google sign-in happens in your browser), so they appear only for files shared by link, as in Workshop's live preview.
- Opening a Drive file or folder link works: it opens in your browser.
- A second start while the app is running does not use a new Launcher ticket; the running window is brought forward as it is.
- **A sign-on request that gets no answer.** The app waits at most 10 seconds for `mode=signon` (showing "Opening…"), then opens its own sign-in. In about 150 hidden test starts on this PC, the sign-on of 3 starts waited the whole 10 seconds without ever reaching the local stand-in, in two short bursts; the page itself loaded normally straight afterwards. It did not happen in two runs of 40 starts made one after another with nothing else running, and the cause was not found. The effect for a person would be a 10 second wait and then the normal Google sign-in for that one start.
- The executable is not code signed, like the other private STL apps.

## The old Tauri wrapper (deprecated)

Before the Electron app there was a Tauri wrapper (`src-tauri/`, `npm run desktop:build` / `desktop:dev`, the GitHub workflow `.github/workflows/desktop.yml`, return scheme `stl-tavern-cook-book://auth`). It is **deprecated**: it has no Launcher sign-on, is not installed or updated through STL Launcher, and needs Rust, the C++ build tools and WebView2 to build. Its code and its sign-in path in the web app (`isTauriDesktopShell`) are left in place and still work; nothing new should be built on it. The workflow still builds its installer on pushes to `main`; turn it off when the Electron app has replaced it.
