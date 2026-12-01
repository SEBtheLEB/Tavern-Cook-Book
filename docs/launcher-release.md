# Releasing the desktop app through STL Launcher

How a version of The Tavern Cook Book desktop app (`docs/desktop-app.md`) gets from this repository into STL Launcher. Modelled on STL Architect's release steps (STL Architect `docs/development.md` section 15, STL Launcher `docs/stl-architect.md`).

**Status, December 1, 2026: prepared only.** Version 1.1.0 was packaged and smoke checked on this PC. Nothing has been published, no account was invited, the web app is not deployed and Launcher sign-on is not enabled anywhere. Every step below that changes something outside this PC is marked **owner go-ahead**: it is not to be run by an agent without the owner saying so for that step.

In the Launcher's catalogue the app is: app id **`tavern-cook-book`**, kind `app`, channel **`stable`**, entry `Application/The Tavern Cook Book.exe`.

## Before the first release

These are needed once. Until they are done the app still opens and signs in with Google, but without Launcher sign-on.

1. **Deploy the web app and backend** (owner go-ahead). The desktop app shows the deployed website, and the website needs this repository's changes to talk to the app: commit, push to GitHub, and let the Vercel Git integration deploy (`AGENTS.md`, "Publish Preference"). To see that the new backend is live: `POST /api/session?mode=signon` with an empty body answers `400` (the backend before this change answers `401`).
2. **Create the account-link table** (owner go-ahead). Launcher sign-on stores which STL account is which team member in `tavern_account_links`. It is part of the game changes migration (`supabase/migrations/20261201000000_tavern_change_requests.sql`, `docs/game-changes.md` "The migration"). On the shared studio project the backend role also needs `delete` on that table (the ready-to-run file for that project, `supabase/shared-studio/20261201000000_tavern_change_requests.tavern-schema.sql`, grants it).
3. **Sign-on in the STL account service and the Launcher** (owner go-ahead; not built in the Launcher checkout on this PC as of this date). Two halves are needed and neither is in this repository:
   - `https://stlproductionz.io/api/studio` answers `{"action":"app.signon.exchange","appId":"tavern-cook-book","ticket"}` for a caller holding the app's secret, with the claims listed in `docs/desktop-app.md`.
   - STL Launcher, for an app with sign-on enabled, starts it with `STL_APP_SIGNON_TICKET`, `STL_APP_SIGNON_EXPIRES_AT`, `STL_APP_SIGNON_ISSUER`, `STL_APP_ID`, `STL_APP_CHANNEL` and `STL_ACCOUNT_NAME`.
4. **Enable sign-on for `tavern-cook-book`** (owner go-ahead): in the STL account service, turn sign-on on for the app and create its secret; put the same value in the Cook Book's Vercel project as `TAVERN_STL_SIGNON_SECRET` (and, only if they differ from the defaults, `TAVERN_STL_SIGNON_EXCHANGE_URL` and `TAVERN_STL_SIGNON_ISSUER`). Type the secret into the two settings pages yourself; it must never be put in a file, a chat or a command line. How sign-on is switched on in the service is to be written here once that half exists.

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

Anyone else gets an invitation link (written to its own file in `.cache`, never printed), opens it signed in to their STL account, and is then approved:

```powershell
.\node_modules\electron\dist\electron.exe .cache\tavern-cook-book-publish.cjs --invite <email>
```

```powershell
.\node_modules\electron\dist\electron.exe .cache\tavern-cook-book-publish.cjs --approve <email>
```

### 7. First start for each teammate

1. Install **The Tavern Cook Book** in STL Launcher and open it.
2. If their STL account's verified email is the email they are on the Cook Book team with, they are signed in at once and the link is made by itself.
3. Otherwise the sign-in screen says "Signed in to STL Launcher as *name*. Sign in with Google once to link your Cook Book account." They sign in with Google in the browser once; after that the Launcher signs them straight in.
4. If someone linked the wrong Google account, an admin removes the link (`docs/desktop-app.md`, "Removing a link") and they link again.

### 8. Record the release

Add a row here after publishing.

| Version | Published (UTC) | ZIP bytes | Files | SHA-256 | Notes |
|---|---|---|---|---|---|
| 1.1.0 | not published | | | | First Electron build. Packaged and smoke checked locally on 2026-12-01; the exact bytes and SHA-256 of a build are in its `receipt.json` (a rebuild gives a different ZIP). |

## Not verified

- Publishing, `--check`, `--verify-install`, invitations and grants for this app: the script was written from `stl-editor-publish.cjs` and has never been run.
- Installing and opening the app from a real STL Launcher, on this PC or another.
- Launcher sign-on end to end with the real STL account service (it does not exist yet); only with local stand-ins.
- The deployed website with the app's bridge.
