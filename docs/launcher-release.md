# Releasing the desktop app through STL Launcher

How a version of The Tavern Cook Book desktop app (`docs/desktop-app.md`) gets from this repository into STL Launcher. Modelled on STL Architect's release steps (STL Architect `docs/development.md` section 15, STL Launcher `docs/stl-architect.md`).

**Status, December 1, 2026: version 1.1.0 is published**, to the owner account only. The web app and backend are deployed, sign-on is on for the app in the STL account service, STL Launcher 0.5.6 passes the ticket, and the account-link table exists. Every step below that changes something outside this PC is marked **owner go-ahead**: it is not to be run by an agent without the owner saying so.

In the Launcher's catalogue the app is: app id **`tavern-cook-book`**, kind `app`, channel **`stable`**, entry `Application/The Tavern Cook Book.exe`.

## Before the first release

These are needed once. Where they stand on December 1, 2026:

1. **Deploy the web app and backend**: done. `main` holds this work (pull request 2) and Vercel deployed it. To see that a backend has it: `POST /api/session?mode=signon` with an empty body answers `400` (the backend before this change answers `401`).
2. **Create the account-link table**: done. Launcher sign-on stores which STL account is which team member in `tavern_account_links`, one of the game changes tables. Production runs on the shared studio project, so the file that was run in its Supabase SQL editor is `supabase/shared-studio/20261201000000_tavern_change_requests.tavern-schema.sql` (`docs/game-changes.md`, "The migration"). A backend without the table answers `503 STL Launcher sign-on is not set up for the Cook Book yet.` and the app uses its own Google sign-in.
3. **Sign-on in the STL account service and the Launcher**: done. `https://stlproductionz.io/api/studio` answers `app.signon` and `app.signon.exchange` (website pull request 11, contract in the website's `docs/app-sign-on.md`), and STL Launcher 0.5.6 starts a sign-on app with `STL_APP_SIGNON_TICKET`, `STL_APP_SIGNON_EXPIRES_AT`, `STL_APP_SIGNON_ISSUER`, `STL_APP_ID`, `STL_APP_CHANNEL` and `STL_ACCOUNT_NAME` (Launcher `docs/app-sign-on.md`).
4. **Enable sign-on for `tavern-cook-book`**: done. The app record has `signOn: true` (set by the publish script's `app.save`). One random secret was generated on the work PC and stored, without being shown or written to a file, as `STUDIO_APP_SIGNON_TAVERN_COOK_BOOK_CLIENT_SECRET` on the website's Vercel project (named by `STUDIO_APP_SIGNON_CLIENTS`) and as `TAVERN_STL_SIGNON_SECRET` on the Cook Book's. To replace it, generate a new value and set it in both places the same way (`vercel env add <NAME> production --sensitive --force`, value on standard input), then redeploy both; it must never be put in a file, a chat or a command line.

## Every release

### 1. Raise the version

Versions are immutable once published. Raise `version` in `package.json` (and the two matching lines at the top of `package-lock.json`). `src/utils/appVersion.ts` is the version shown inside the Cook Book and follows its own rule (`AGENTS.md`, "Version Tagging"); it does not have to change.

Only the files in `desktop/` are in the package. A change to the web app or backend alone needs a deployment, not a new desktop release.

### 2. Check

```powershell
npm.cmd run typecheck
```

```powershell
npm.cmd test
```

```powershell
npm.cmd run build
```

### 3. Package

C: is nearly full on this PC, so build on D:.

```powershell
npm.cmd run desktop:package -- --out "D:\claude-temp\tavern-hub\package"
```

It writes `D:\claude-temp\tavern-hub\package\tavern-cook-book-<version>\The-Tavern-Cook-Book-<version>.zip` and `receipt.json` (bytes, SHA-256, files). It refuses to overwrite a build of the same version; `--replace` is only for a local build that was never published.

### 4. Smoke check the packaged app

```powershell
npm.cmd run desktop:smoke -- "D:\claude-temp\tavern-hub\package\tavern-cook-book-<version>\dist\win-unpacked" --scratch "D:\claude-temp\tavern-hub\smoke"
```

Hidden, isolated, against a local stand-in; it must end with `smoke-desktop: PASS`. It stops only the exe it started.

### 5. Publish (owner go-ahead)

From `STL Dev\STL Launcher`, with the owner's signed-in Launcher profile (`.cache\clip-owner-profile`). The script is `.cache\tavern-cook-book-publish.cjs`: `stl-editor-publish.cjs` with this app's identity. `.cache` is local and not committed, so the script exists only on this PC. It never prints account tokens, signed URLs or invitation links; its receipt is `.cache\tavern-cook-book-publish-status.json`.

Read only: what the catalogue holds for this app now.

```powershell
.\node_modules\electron\dist\electron.exe .cache\tavern-cook-book-publish.cjs --check
```

Publish (registers the app the first time, uploads, reads the release back and compares the SHA-256). **Owner go-ahead.**

```powershell
.\node_modules\electron\dist\electron.exe .cache\tavern-cook-book-publish.cjs --publish "D:\claude-temp\tavern-hub\package\tavern-cook-book-<version>\The-Tavern-Cook-Book-<version>.zip" --notes "What changed"
```

Install the live release in a throwaway profile and run the Launcher's pre-launch integrity check (downloads from the service; the app itself is not started). **Owner go-ahead.**

```powershell
.\node_modules\electron\dist\electron.exe .cache\tavern-cook-book-publish.cjs --verify-install <version>
```

Optional poster and hero art (`scripts/make-app-art.cjs` in the Launcher makes the two files). **Owner go-ahead.**

```powershell
.\node_modules\electron\dist\electron.exe .cache\tavern-cook-book-publish.cjs --art <folder with tavern-cook-book-poster.jpg and tavern-cook-book-hero.jpg>
```

### 6. Give the team access (owner go-ahead, per person)

A published app is seen by the owner account only. Each teammate needs a grant on the `stable` channel. Being able to install the app does not put anyone on the Cook Book team: that is still the team list in the Cook Book's Settings, and the backend checks it on every request.

Accounts approved on another STL app before get it at once:

```powershell
.\node_modules\electron\dist\electron.exe .cache\tavern-cook-book-publish.cjs --accounts
```

```powershell
.\node_modules\electron\dist\electron.exe .cache\tavern-cook-book-publish.cjs --grant <email>
```

Anyone else gets an invitation link (written to its own file in `.cache`, never printed), opens it signed in to their STL account, and is then approved. The service sends no email: the link in that file is the only way in, and it is valid for seven days.

```powershell
.\node_modules\electron\dist\electron.exe .cache\tavern-cook-book-publish.cjs --invite <email>
```

```powershell
.\node_modules\electron\dist\electron.exe .cache\tavern-cook-book-publish.cjs --approve <email>
```

If an invitation's link is lost before anyone claimed it, withdraw it and invite again:

```powershell
.\node_modules\electron\dist\electron.exe .cache\tavern-cook-book-publish.cjs --revoke-invite <email>
```

A person the app is shared with also has to be on the Cook Book team (Settings, access list), or their Google sign-in inside the app is refused.

### 7. First start for each teammate

1. Install **The Tavern Cook Book** in STL Launcher and open it.
2. If their STL account's verified email is the email they are on the Cook Book team with, they are signed in at once and the link is made by itself.
3. Otherwise the sign-in screen says "Signed in to STL Launcher as *name*. Sign in with Google once to link your Cook Book account." They sign in with Google in the browser once; after that the Launcher signs them straight in.
4. If someone linked the wrong Google account, an admin removes the link (`docs/desktop-app.md`, "Removing a link") and they link again.

### 8. Record the release

Add a row here after publishing.

| Version | Published (UTC) | ZIP bytes | Files | SHA-256 | Notes |
|---|---|---|---|---|---|
| 1.1.0 | 2026-12-01 17:27 | 117,874,590 | 83 | `7e6643b69bb30ea8c274c18884a089bd255397756e4a2fbd3c8a57a6370a4949` | First Electron build. Owner account only; no teammate has a grant yet. Read back from the catalogue and installed into a throwaway profile with the integrity check. |

## Verified and not verified

Verified on December 1, 2026:

- `--check`, `--publish` and `--verify-install 1.1.0` of the publish script against the live catalogue.
- A real sign-on ticket: the STL service issued it to the owner's Launcher session, the Cook Book backend exchanged it and answered `needsLink` (no link exists for that STL account yet), and a second use was refused (`.cache\tavern-cook-book-signon-check.cjs` in the Launcher folder; it prints statuses only).
- STL Launcher 0.5.6 (source) installed the live release and would start it with the six sign-on variables.

Not verified:

- `--approve` and `--art` for this app: never run. `--accounts`, `--grant`, `--invite` and `--revoke-invite` were run on December 1, 2026; the one invitation made was withdrawn again (it was for the owner's own account, which has every app without one), so no teammate has the app yet.
- Installing and opening the app from an installed STL Launcher, on this PC or another, and a complete sign-in there: the first-time Google link, then a start that is signed straight in.
- A Google sign-in from the app's window.
