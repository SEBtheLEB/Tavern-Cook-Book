'use strict';
// The Tavern Cook Book desktop app (docs/desktop-app.md). One window that shows the Cook Book web
// app from its own backend origin, so the client always matches the backend, Google sees the
// registered origin and the session cookie is same-origin. This process adds only what a browser
// tab cannot: Google sign-in through the system browser, and the STL Launcher's single sign-on.
const { app, BrowserWindow, Menu, ipcMain, nativeImage, net, screen, session, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { resolveAppUrl, createPolicy } = require('./app-url.cjs');
const { takeSignOnEnvironment, readSignOnAnswer } = require('./signon-env.cjs');
const { startReceiver } = require('./signin-receiver.cjs');
const { MIN_SIZE, fitBounds, readWindowState, writeWindowState } = require('./window-state.cjs');

// Before anything else: the Launcher's sign-on ticket leaves the environment, so nothing this
// process starts later can inherit it. It lives in this object only, and is never logged.
const launcherSignOn = takeSignOnEnvironment(process.env);

const PRODUCT = 'The Tavern Cook Book';
const PARTITION = 'persist:tavern-cook-book';
const SHELL_PAGE = path.join(__dirname, 'shell.html');
const SHELL_PAGE_URL = pathToFileURL(SHELL_PAGE).href;
const REQUEST_TIMEOUT_MS = 10000;
const ALLOWED_PERMISSIONS = new Set(['clipboard-sanitized-write', 'fullscreen']);
const VERSION = (() => { try { return String(require('../package.json').version || ''); } catch { return ''; } })();

// A hidden run (tests, the packaged smoke check) never shows a window, a dialog or a browser.
const HIDDEN = process.env.TAVERN_COOKBOOK_HIDDEN === '1' || process.argv.includes('--hidden');
const DEVTOOLS = process.argv.includes('--devtools');
const target = resolveAppUrl(process.env);
const policy = createPolicy(target.origin);
// The packaged smoke check (scripts/smoke-desktop.cjs): hidden and against a loopback stand-in only.
const SMOKE_REPORT = HIDDEN && policy.loopback && process.env.TAVERN_COOKBOOK_SMOKE_REPORT ? path.resolve(process.env.TAVERN_COOKBOOK_SMOKE_REPORT) : '';

app.setName(PRODUCT);
app.setPath('userData', process.env.TAVERN_COOKBOOK_USER_DATA
  ? path.resolve(process.env.TAVERN_COOKBOOK_USER_DATA)
  : path.join(app.getPath('appData'), PRODUCT));
if (process.platform === 'win32') app.setAppUserModelId('com.stlproductionz.taverncookbook.app');

let window = null, appSession = null, receiver = null, smoke = null;
/** {type:"stl-workshop-session", appId, user:{email,name,role}} once the Launcher's sign-on succeeded. */
let launcherSession = null;
/** {token, name, expiresAt}: an STL account that still has to be linked to a Cook Book member. Memory only. */
let pendingLink = null;
const diagnostics = { signOn: { reason: launcherSignOn.reason, attempted: false, status: 0, outcome: 'none' }, refused: [], held: [] };

const log = message => { if (!HIDDEN || process.env.TAVERN_COOKBOOK_LOG === '1') console.log(`[tavern-cook-book] ${message}`); };
/** For the diagnostics only: an address without its query, so no return address or token is kept. */
const withoutQuery = value => { try { const url = new URL(String(value)); return url.origin + url.pathname; } catch { return 'unreadable address'; } };

// A second start hands over to the running window and leaves.
const firstInstance = app.requestSingleInstanceLock();
if (!firstInstance) { app.quit(); setTimeout(() => app.exit(0), 2000); }
app.on('second-instance', () => {
  if (!window || window.isDestroyed() || HIDDEN) return;
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
});

// ---- Where the window may go -------------------------------------------------------------------

/** Opens an address in the system browser: HTTPS only (or the app's own sign-in page). */
function openInBrowser(value, { signIn = false } = {}) {
  const url = signIn ? (policy.signInUrlAllowed(value) ? value : '') : policy.externalUrl(value);
  if (!url) { diagnostics.refused.push(withoutQuery(value)); return false; }
  if (HIDDEN) { diagnostics.held.push(withoutQuery(url)); return false; }
  shell.openExternal(url).catch(() => {});
  return true;
}

function lockNavigation(contents) {
  // Anything that is not a page of the Cook Book leaves the window: it opens in the system browser instead.
  contents.setWindowOpenHandler(({ url }) => { openInBrowser(url); return { action: 'deny' }; });
  contents.on('will-navigate', (event, url) => {
    if (policy.isAppUrl(url)) return;
    event.preventDefault();
    openInBrowser(url);
  });
  contents.on('will-redirect', (event, url, _isInPlace, isMainFrame) => {
    if (!isMainFrame || policy.isAppUrl(url)) return;
    event.preventDefault();
    diagnostics.refused.push(withoutQuery(url));
  });
  // Defence in depth: should the main frame ever land anywhere else, it goes back to the app's own page.
  contents.on('did-navigate', (_event, url) => {
    if (!policy.isAppUrl(url) && !isShellPage(url)) { diagnostics.refused.push(withoutQuery(url)); showShellPage('offline'); }
  });
}

const isShellPage = value => String(value || '').split('#')[0] === SHELL_PAGE_URL;

app.on('web-contents-created', (_event, contents) => {
  contents.on('will-attach-webview', event => event.preventDefault());
  if (contents.getType() !== 'window') {
    contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  }
});

function configureSession(ses) {
  // Everything is refused except copying to the clipboard and full screen, and those only for the Cook Book itself.
  ses.setPermissionRequestHandler((contents, permission, callback, details) => {
    const from = (details && details.requestingUrl) || (contents && contents.getURL()) || '';
    callback(ALLOWED_PERMISSIONS.has(permission) && policy.isAppUrl(from));
  });
  ses.setPermissionCheckHandler((_contents, permission, requestingOrigin) => (
    ALLOWED_PERMISSIONS.has(permission) && policy.isAppOrigin(requestingOrigin)
  ));
  ses.setDevicePermissionHandler?.(() => false);
  // Downloads always ask where to save. A hidden run cannot ask, so it downloads nothing.
  ses.on('will-download', (event, item) => {
    if (HIDDEN) { event.preventDefault(); return; }
    const name = path.basename(item.getFilename() || 'download').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_') || 'download';
    item.setSaveDialogOptions({ title: 'Save from The Tavern Cook Book', defaultPath: path.join(app.getPath('downloads'), name) });
  });
}

// ---- STL Launcher single sign-on ---------------------------------------------------------------

/**
 * A JSON POST to the Cook Book backend from the window's own session, so its cookies are the window's.
 * The body is sent in one piece with its length and the wait is bounded: when no answer comes in time
 * the app goes on to its own sign-in. (In hidden test runs a few of these requests sat for the whole
 * time-out without reaching the server; the cause was not found. docs/desktop-app.md, "Known limits".)
 */
function postFromSession(url, body) {
  return new Promise((resolve, reject) => {
    const payload = Buffer.from(JSON.stringify(body), 'utf8');
    const request = net.request({ method: 'POST', url, session: appSession, credentials: 'include', redirect: 'error' });
    let settled = false;
    const settle = (finish, value) => { if (settled) return; settled = true; clearTimeout(timer); finish(value); };
    const timer = setTimeout(() => {
      settle(reject, Object.assign(new Error('The Cook Book did not answer in time.'), { code: 'TIMEOUT' }));
      try { request.abort(); } catch { /* already finished */ }
    }, REQUEST_TIMEOUT_MS);
    request.setHeader('Content-Type', 'application/json');
    request.setHeader('Accept', 'application/json');
    request.on('response', response => {
      const chunks = [];
      let size = 0;
      response.on('data', chunk => { size += chunk.length; if (size <= 65536) chunks.push(chunk); });
      response.on('end', () => {
        let answer = null;
        try { answer = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { answer = null; }
        settle(resolve, { status: response.statusCode, answer });
      });
      response.on('error', error => settle(reject, error));
    });
    request.on('error', error => settle(reject, error));
    request.on('abort', () => settle(reject, Object.assign(new Error('The request was stopped.'), { code: 'TIMEOUT' })));
    request.end(payload);
  });
}

/**
 * Posts the Launcher's ticket once, before the Cook Book loads. Signed in: the session cookie is
 * already in the window's session and the page is told who it is. Not linked yet: the link token
 * waits in memory for one Google sign-in. Anything else: the app signs in on its own, silently.
 */
async function runLauncherSignOn() {
  const ticket = launcherSignOn.ticket;
  launcherSignOn.ticket = '';
  if (!ticket) return;
  diagnostics.signOn.attempted = true;
  // One more try when the request itself failed (no answer at all, and not a timeout). A ticket the
  // backend did receive is spent, so a second try can only be refused: either way nothing is lost.
  for (let attempt = 1; attempt <= 2; attempt++) {
    diagnostics.signOn.requests = attempt;
    try {
      const { status, answer } = await postFromSession(policy.sessionUrl('signon'), { ticket });
      diagnostics.signOn.status = status;
      const result = readSignOnAnswer(status, answer, launcherSignOn.accountName);
      diagnostics.signOn.outcome = result.outcome;
      if (result.outcome === 'signed-in') launcherSession = result.session;
      if (result.outcome === 'needs-link') pendingLink = result.link;
      log(`STL Launcher sign-on: ${result.outcome}.`);
      return;
    } catch (error) {
      diagnostics.signOn.outcome = 'failed';
      // The kind of failure only (a network error or a timeout); the request body is never part of it.
      const kind = String((error && (error.code || error.name)) || 'error').slice(0, 60);
      diagnostics.signOn.error = kind + ': ' + String((error && error.message) || '').replace(/https?:\S+/g, '<address>').slice(0, 80);
      if (attempt === 2 || kind === 'TIMEOUT' || !window || window.isDestroyed()) break;
      await new Promise(resolve => setTimeout(resolve, 400));
    }
  }
  log('STL Launcher sign-on: not available, using the Cook Book sign-in.');
}

// ---- The page's bridge (desktop/preload.cjs) ---------------------------------------------------

/** Only the Cook Book's own page, in the window's main frame, may use the bridge. */
function fromApp(event) {
  if (!window || window.isDestroyed() || event.sender !== window.webContents) return false;
  const frame = event.senderFrame;
  return !!frame && frame === window.webContents.mainFrame && policy.isAppUrl(frame.url);
}

function deliverCredential(token) {
  if (!window || window.isDestroyed() || !policy.isAppUrl(window.webContents.getURL())) return;
  window.webContents.send('tavern:credential', token);
  if (HIDDEN) return;
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
}

function registerBridge() {
  ipcMain.handle('tavern:request-session', event => (fromApp(event) && launcherSession ? JSON.parse(JSON.stringify(launcherSession)) : null));

  ipcMain.handle('tavern:sign-in', async event => {
    if (!fromApp(event)) return { ok: false };
    receiver?.close();
    receiver = null;
    let current = null;
    const finished = () => { if (receiver === current) receiver = null; };
    current = await startReceiver({
      // The credential goes straight to the page, which creates the Cook Book session with it. Nothing is stored here.
      onCredential: ({ token }) => { finished(); deliverCredential(token); },
      onError: error => { finished(); log(`Google sign-in was not completed: ${error.message}`); },
    });
    receiver = current;
    const opened = openInBrowser(policy.signInUrl(current.returnUrl), { signIn: true });
    if (!opened) { current.close(); finished(); }
    return { ok: opened };
  });

  ipcMain.handle('tavern:sign-out', event => {
    if (!fromApp(event)) return { ok: false };
    launcherSession = null;
    pendingLink = null;
    receiver?.close();
    receiver = null;
    return { ok: true };
  });

  ipcMain.handle('tavern:account-link', async (event, request) => {
    const none = { pending: false, name: '', linked: false };
    if (!fromApp(event)) return none;
    if (pendingLink && pendingLink.expiresAt && pendingLink.expiresAt <= Date.now()) pendingLink = null;
    if (!pendingLink) return none;
    const link = pendingLink;
    if (!request || request.complete !== true) return { pending: true, name: link.name, linked: false };
    try {
      // The page has just signed in, so the window's session carries that member's cookie.
      const { status, answer } = await postFromSession(policy.sessionUrl('link'), { linkToken: link.token });
      if (status === 200 && answer && answer.ok === true) {
        pendingLink = null;
        log('STL account linked to the signed-in Cook Book member.');
        return { pending: false, name: link.name, linked: true };
      }
      // Linked to someone else already: asking again with this token cannot work.
      if (status === 409) pendingLink = null;
    } catch { /* the Launcher asks again the next time it opens the app */ }
    return { pending: !!pendingLink, name: link.name, linked: false };
  });

  ipcMain.on('tavern:shell-retry', event => {
    if (!window || window.isDestroyed() || event.sender !== window.webContents) return;
    if (isShellPage(event.senderFrame && event.senderFrame.url)) loadApp();
  });
}

// ---- Window ------------------------------------------------------------------------------------

function showShellPage(state) {
  if (!window || window.isDestroyed()) return Promise.resolve();
  const loaded = window.loadFile(SHELL_PAGE, { hash: state }).catch(() => {});
  if (state === 'offline' && smoke) loaded.then(() => smoke.offline());
  return loaded;
}

function loadApp() {
  if (!window || window.isDestroyed()) return Promise.resolve();
  // A failure is handled by did-fail-load below, which shows the "not connected" page.
  return window.loadURL(target.url).catch(() => {});
}

function createWindow() {
  const stateFile = path.join(app.getPath('userData'), 'window-state.json');
  const bounds = fitBounds(HIDDEN ? null : readWindowState(stateFile), screen.getAllDisplays().map(display => display.workArea));
  const iconFile = [path.join(__dirname, 'icon.ico'), path.join(__dirname, '..', 'src-tauri', 'icons', 'icon.ico')].find(file => fs.existsSync(file));
  window = new BrowserWindow({
    ...(HIDDEN
      ? { x: -32000, y: -32000, width: 1280, height: 800, skipTaskbar: true, focusable: false }
      : { ...(bounds.x === undefined ? {} : { x: bounds.x, y: bounds.y }), width: bounds.width, height: bounds.height }),
    minWidth: MIN_SIZE.width, minHeight: MIN_SIZE.height, show: false, title: PRODUCT, backgroundColor: '#f2dfb8', autoHideMenuBar: true,
    icon: iconFile ? nativeImage.createFromPath(iconFile) : undefined,
    webPreferences: {
      session: appSession, preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true, sandbox: true, nodeIntegration: false, nodeIntegrationInWorker: false, nodeIntegrationInSubFrames: false,
      webviewTag: false, webSecurity: true, allowRunningInsecureContent: false, devTools: DEVTOOLS, spellcheck: true,
      additionalArguments: [`--tavern-origin=${policy.origin}`, `--tavern-app-version=${VERSION}`],
    },
  });
  const contents = window.webContents;
  lockNavigation(contents);
  window.on('page-title-updated', event => event.preventDefault());
  window.once('ready-to-show', () => {
    if (HIDDEN || !window || window.isDestroyed()) return;
    if (bounds.maximized) window.maximize();
    window.show();
  });
  contents.on('did-fail-load', (_event, code, _description, url, isMainFrame) => {
    // -3 is a navigation this process cancelled itself (a refused address, or a newer load).
    if (!isMainFrame || code === -3 || isShellPage(url)) return;
    log(`The Cook Book could not be reached (${code}).`);
    showShellPage('offline');
  });
  contents.on('render-process-gone', (_event, details) => {
    if (details.reason === 'clean-exit') return;
    log(`The page stopped (${details.reason}).`);
    setTimeout(() => showShellPage('offline'), 200);
  });
  contents.on('did-finish-load', () => {
    if (smoke && policy.isAppUrl(contents.getURL())) smoke.run();
  });
  window.on('close', () => {
    if (HIDDEN || !window || window.isDestroyed()) return;
    writeWindowState(stateFile, { ...window.getNormalBounds(), maximized: window.isMaximized() });
  });
  window.on('closed', () => { window = null; receiver?.close(); receiver = null; });
  if (DEVTOOLS && !HIDDEN) contents.once('did-finish-load', () => contents.openDevTools({ mode: 'detach' }));
}

function buildMenu() {
  // Kept out of sight (Alt shows it); it is here for its keyboard shortcuts.
  const view = [
    { label: 'Reload', accelerator: 'CmdOrCtrl+R', click: () => loadApp() },
    { label: 'Reload', accelerator: 'F5', visible: false, click: () => loadApp() },
    { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' },
  ];
  if (DEVTOOLS) view.push({ type: 'separator' }, { role: 'toggleDevTools' });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'File', submenu: [{ role: 'quit' }] },
    { label: 'Edit', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
    { label: 'View', submenu: view },
  ]));
}

app.whenReady().then(async () => {
  if (!firstInstance) return;
  if (target.ignored) log('TAVERN_COOKBOOK_URL was ignored: only a loopback address may replace the Cook Book address.');
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  configureSession(session.defaultSession);
  appSession = session.fromPartition(PARTITION);
  configureSession(appSession);
  if (SMOKE_REPORT) {
    smoke = require('./smoke-report.cjs').create({
      file: SMOKE_REPORT, app, policy, diagnostics, hidden: HIDDEN, version: VERSION,
      getWindow: () => window, getSession: () => appSession,
    });
  }
  buildMenu();
  registerBridge();
  createWindow();
  await showShellPage('opening');
  await runLauncherSignOn();
  await loadApp();
});

app.on('window-all-closed', () => app.quit());
