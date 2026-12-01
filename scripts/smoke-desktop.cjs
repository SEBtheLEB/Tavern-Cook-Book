'use strict';
// Smoke test of the PACKAGED desktop app (docs/desktop-app.md). It starts "The Tavern Cook Book.exe"
// hidden and off-screen, with a throwaway user-data folder, against a tiny stand-in for the Cook Book
// backend on a loopback port. Nothing leaves this computer: no production site, no Google, no STL service.
//
//   node scripts/smoke-desktop.cjs <folder holding "The Tavern Cook Book.exe"> [--scratch <folder>] [--keep]
//
// Four starts:
//   signed-in   a fake Launcher ticket the stand-in accepts: the ticket is posted to /api/session?mode=signon
//               exactly once, before the page loads; the session cookie reaches the window; the page gets the
//               session through the bridge; the ticket is gone from the app's environment and from its files.
//   needs-link  the stand-in answers needsLink: the bridge reports the waiting account, and no link token reaches the page.
//   no-ticket   no Launcher variables: nothing is posted, and the app opens its own sign-in.
//   unreachable the address answers nothing: the sign-on fails silently and the app shows its own "not connected"
//               page with Retry, which gets no bridge.
// Every start also checks: the stand-in page loaded, window.stlDesktopHost exists and is frozen, the page has
// no Node access, leaving the origin (window.open and location) is refused, the window never became visible.
// The app writes what it saw to a report file (desktop/smoke-report.cjs) and quits; anything left running is stopped.
const { spawn, execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const EXECUTABLE = 'The Tavern Cook Book.exe';
const arg = name => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : null; };
const version = require('../package.json').version;
const appDir = path.resolve(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : path.join(__dirname, '..', 'Builds', `tavern-cook-book-${version}`, 'dist', 'win-unpacked'));
const exe = path.join(appDir, EXECUTABLE);
if (!fs.existsSync(exe)) { console.error(`No "${EXECUTABLE}" in ${appDir}. Run npm run desktop:package first, or pass the folder.`); process.exit(1); }
const scratchRoot = path.resolve(arg('--scratch') || path.join(os.tmpdir(), 'tavern-cook-book-smoke'));
const keep = process.argv.includes('--keep');

const SMOKE_USER = { email: 'smoke.tester@team.test', name: 'Smoke Tester', role: 'editor' };
const ACCOUNT_ID = '3f0c2a52-1d9b-4c66-9d5e-0b1a7c2d9e10';
const SIGNON_NAMES = ['STL_APP_SIGNON_TICKET', 'STL_APP_SIGNON_EXPIRES_AT', 'STL_APP_SIGNON_ISSUER', 'STL_APP_ID', 'STL_APP_CHANNEL', 'STL_ACCOUNT_NAME'];

/** The stand-in backend: the three things the shell touches, and a record of every request. */
function startStandIn({ answer }) {
  // connections and arrived (request headers received) tell a request that never came from one that never finished.
  const seen = { requests: [], signOnBodies: [], pageCookies: [], connections: 0, arrived: [] };
  const server = http.createServer((request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1');
    seen.arrived.push(`${request.method} ${url.pathname}${url.search}`);
    const chunks = [];
    request.on('data', chunk => chunks.push(chunk));
    request.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8');
      seen.requests.push(`${request.method} ${url.pathname}${url.search}`);
      const json = (status, value, headers = {}) => { response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers }); response.end(JSON.stringify(value)); };
      if (request.method === 'POST' && url.pathname === '/api/session' && url.searchParams.get('mode') === 'signon') {
        let ticket = '';
        try { ticket = String(JSON.parse(body).ticket || ''); } catch { ticket = ''; }
        seen.signOnBodies.push(ticket);
        const reply = answer(ticket);
        return json(reply.status, reply.body, reply.cookie ? { 'set-cookie': reply.cookie } : {});
      }
      if (url.pathname === '/api/session') return json(401, { ok: false, error: 'Stand-in: no session.' });
      if (request.method === 'GET' && url.pathname === '/') {
        seen.pageCookies.push(String(request.headers.cookie || ''));
        response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
        return response.end('<!doctype html><html data-tavern-stand-in="1"><head><meta charset="utf-8"><title>Stand-in page title</title></head><body><h1>Cook Book stand-in</h1></body></html>');
      }
      response.writeHead(404, { 'content-type': 'text/plain' });
      response.end('Not found.');
    });
  });
  server.on('connection', () => { seen.connections += 1; });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({ origin: `http://127.0.0.1:${server.address().port}`, seen, close: () => new Promise(done => { server.closeAllConnections?.(); server.close(() => done()); }) }));
  });
}

/** Processes still running from this exact exe (Windows). */
function leftovers() {
  if (process.platform !== 'win32') return [];
  const script = `Get-CimInstance Win32_Process -Filter "Name='${EXECUTABLE}'" | Where-Object { $_.ExecutablePath -eq '${exe.replace(/'/g, "''")}' } | ForEach-Object { $_.ProcessId }`;
  try { return execFileSync('powershell.exe', ['-NoProfile', '-Command', script], { encoding: 'utf8' }).split(/\s+/).filter(Boolean).map(Number); } catch { return []; }
}
function stop(pids) {
  for (const pid of pids) { try { execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* already gone */ } }
}

/** True when `needle` occurs in any file under `folder` (the cookie store and caches included). */
function foundOnDisk(folder, needle) {
  const bytes = Buffer.from(needle, 'utf8'), wide = Buffer.from(needle, 'utf16le');
  const walk = directory => fs.readdirSync(directory, { withFileTypes: true }).some(entry => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return walk(file);
    try {
      if (fs.statSync(file).size > 64 * 1024 * 1024) return false;
      const data = fs.readFileSync(file);
      return data.includes(bytes) || data.includes(wide);
    } catch { return false; }
  });
  return fs.existsSync(folder) ? walk(folder) : false;
}

async function scenario(name, { ticket, answer, unreachable = false }) {
  const standIn = await startStandIn({ answer });
  // Nothing listens on the address any more: every request is refused at once.
  if (unreachable) await standIn.close();
  const folder = path.join(scratchRoot, `${name}-${crypto.randomBytes(4).toString('hex')}`);
  const userData = path.join(folder, 'user-data'), reportFile = path.join(folder, 'report.json');
  fs.mkdirSync(userData, { recursive: true });
  const env = { ...process.env, TAVERN_COOKBOOK_URL: standIn.origin, TAVERN_COOKBOOK_HIDDEN: '1', TAVERN_COOKBOOK_USER_DATA: userData, TAVERN_COOKBOOK_SMOKE_REPORT: reportFile, TAVERN_COOKBOOK_LOG: '1' };
  delete env.ELECTRON_RUN_AS_NODE;
  for (const key of SIGNON_NAMES) delete env[key];
  if (ticket) Object.assign(env, {
    STL_APP_SIGNON_TICKET: ticket, STL_APP_SIGNON_EXPIRES_AT: new Date(Date.now() + 5 * 60000).toISOString(), STL_APP_SIGNON_ISSUER: 'https://stlproductionz.io',
    STL_APP_ID: 'tavern-cook-book', STL_APP_CHANNEL: 'stable', STL_ACCOUNT_NAME: 'Smoke Launcher Account',
  });

  const started = Date.now();
  let output = '';
  const child = spawn(exe, [], { cwd: appDir, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', chunk => { output += chunk; });
  child.stderr.on('data', chunk => { output += chunk; });
  const exit = await new Promise(resolve => {
    const timer = setTimeout(() => { stop([child.pid]); resolve({ code: null, timedOut: true }); }, 60000);
    child.on('exit', code => { clearTimeout(timer); resolve({ code, timedOut: false }); });
    child.on('error', error => { clearTimeout(timer); resolve({ code: null, timedOut: false, error: error.message }); });
  });
  if (!unreachable) await standIn.close();

  let report = null;
  try { report = JSON.parse(fs.readFileSync(reportFile, 'utf8')); } catch { report = null; }
  const checks = {};
  const check = (label, pass, detail) => { checks[label] = pass ? 'ok' : `FAILED${detail === undefined ? '' : `: ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`; };
  const page = report?.page || {}, bridge = page.bridge || {}, external = report?.external || {};

  check('the app quit by itself', exit.code === 0 && !exit.timedOut, exit);
  if (unreachable) {
    const shown = report?.offline || {};
    check('the app shows its own "not connected" page', report?.ok === false && report?.error === 'The Cook Book page could not be loaded.' && shown.protocol === 'file:' && shown.hash === '#offline' && JSON.stringify(shown.shown) === '["offline"]', report);
    check('that page has Retry, no script and no bridge', shown.retryButton === true && shown.scripts === 0 && shown.desktopHost === 'undefined', shown);
    check('the window title stays the app name', report?.title === 'The Tavern Cook Book', report?.title);
    check('the window was never visible', report?.hidden === true && report?.visible === false);
    check('the sign-on failed silently', report?.signOn?.attempted === true && report?.signOn?.outcome === 'failed' && standIn.seen.signOnBodies.length === 0, report?.signOn);
    check('no Launcher variable is left in the app environment', Array.isArray(report?.environment) && report.environment.length === 0, report?.environment);
    check('the ticket is not in the app output, report or files', !output.includes(ticket) && !JSON.stringify(report || {}).includes(ticket) && !foundOnDisk(folder, ticket));
    return finishScenario();
  }
  check('the app wrote its report', report?.ok === true, report?.error || 'no report');
  check('the window loaded the stand-in page', String(report?.loadedUrl || '').startsWith(standIn.origin + '/') && page.marker === '1', report?.loadedUrl);
  check('the window title stays the app name', report?.title === 'The Tavern Cook Book', report?.title);
  check('the window was never visible', report?.hidden === true && report?.visible === false);
  check('the bridge exists, version 1, frozen', bridge.version === 1 && bridge.appId === 'tavern-cook-book' && bridge.shell === 'electron' && bridge.appVersion === version && bridge.frozen === true && (bridge.methods || []).length === 6, bridge);
  check('no Workshop bridge, no Node in the page', page.workshopHost === 'undefined' && page.node?.require === 'undefined' && page.node?.process === 'undefined', { workshopHost: page.workshopHost, node: page.node });
  check('window.open elsewhere is denied', external.windowOpenDenied === true);
  check('navigating elsewhere is refused', external.stayedOnApp === true, external.urlAfterLeaving);
  // The only non-HTTPS address ever handed over is the app's own sign-in page, here the loopback stand-in.
  const held = external.heldForBrowser || [], ownSignIn = standIn.origin + '/';
  check('only HTTPS would go to the system browser', held.filter(url => url !== ownSignIn).every(url => url.startsWith('https://')) && held.some(url => url.includes('tavern-smoke-popup')) && (external.refused || []).some(url => url.startsWith('http://example.invalid')), external);
  check('sign-in asks for the app sign-in page, and a hidden run opens no browser', external.signInAnswer?.ok === false && held.filter(url => url === ownSignIn).length === 1, external);
  check('no Launcher variable is left in the app environment', Array.isArray(report?.environment) && report.environment.length === 0, report?.environment);

  if (ticket) {
    check('the ticket was posted exactly once', standIn.seen.signOnBodies.length === 1 && standIn.seen.signOnBodies[0] === ticket, { posts: standIn.seen.signOnBodies.length });
    check('the ticket was posted before the page loaded', standIn.seen.requests.findIndex(line => line.startsWith('POST /api/session?mode=signon')) < standIn.seen.requests.findIndex(line => line === 'GET /'), standIn.seen.requests);
    check('the ticket is not in the app output, report or files', !output.includes(ticket) && !JSON.stringify(report || {}).includes(ticket) && !foundOnDisk(folder, ticket));
  } else {
    check('nothing was posted without a ticket', standIn.seen.signOnBodies.length === 0 && report?.signOn?.attempted === false, standIn.seen.requests);
    check('the page gets no session', page.session === null && page.accountLink?.pending === false, page);
  }
  if (name === 'signed-in') {
    check('sign-on succeeded', report?.signOn?.outcome === 'signed-in' && report?.signOn?.status === 200, report?.signOn);
    check('the session cookie reached the window', standIn.seen.pageCookies.some(cookie => cookie.includes('tavern_cookbook_session=smoke-session')) && (report?.cookieNames || []).includes('tavern_cookbook_session'), { pageCookies: standIn.seen.pageCookies.length, cookieNames: report?.cookieNames });
    check('the page gets the session through the bridge', page.session?.type === 'stl-workshop-session' && page.session?.appId === 'tavern-cook-book' && page.session?.user?.email === SMOKE_USER.email && page.session?.user?.role === SMOKE_USER.role && page.session?.user?.name === SMOKE_USER.name, page.session);
  }
  if (name === 'needs-link') {
    check('the bridge reports the waiting account', report?.signOn?.outcome === 'needs-link' && page.accountLink?.pending === true && page.accountLink?.name === 'Unlinked Launcher Person' && page.session === null, { signOn: report?.signOn, accountLink: page.accountLink });
    check('the link token never reaches the page, the output or the report', !JSON.stringify(report || {}).includes('smoke-link-token') && !output.includes('smoke-link-token'));
  }

  return finishScenario();

  function finishScenario() {
    const running = leftovers();
    if (running.length) stop(running);
    check('nothing was left running', running.length === 0, running);
    if (!keep) { try { fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5 }); } catch { /* left for inspection */ } }
    const ok = Object.values(checks).every(value => value === 'ok');
    return { name, ok, seconds: Math.round((Date.now() - started) / 100) / 10, requests: standIn.seen.requests, signOn: report?.signOn, checks, ...(ok ? {} : { connections: standIn.seen.connections, arrived: standIn.seen.arrived }), ...(ok ? {} : { output: output.replaceAll(ticket || '\u0000', '<ticket>').slice(-2000), folder: keep ? folder : undefined }) };
  }
}

(async () => {
  const ticket = () => 'smoke-ticket.' + crypto.randomBytes(24).toString('base64url');
  const before = leftovers();
  if (before.length) { console.error(`This copy is already running (pid ${before.join(', ')}). Close it first.`); process.exit(1); }
  fs.mkdirSync(scratchRoot, { recursive: true });
  const results = [];
  results.push(await scenario('signed-in', {
    ticket: ticket(),
    answer: () => ({ status: 200, body: { ok: true, ...SMOKE_USER, accountId: ACCOUNT_ID, linked: true }, cookie: 'tavern_cookbook_session=smoke-session; Path=/; HttpOnly; SameSite=Lax; Max-Age=600' }),
  }));
  results.push(await scenario('needs-link', {
    ticket: ticket(),
    answer: () => ({ status: 200, body: { ok: false, needsLink: true, account: { name: 'Unlinked Launcher Person' }, linkToken: 'tcl1.smoke-link-token.signature', linkTokenExpiresAt: new Date(Date.now() + 15 * 60000).toISOString() } }),
  }));
  results.push(await scenario('no-ticket', { ticket: '', answer: () => ({ status: 503, body: { ok: false, error: 'Stand-in: sign-on is not set up.' } }) }));
  results.push(await scenario('unreachable', { ticket: ticket(), unreachable: true, answer: () => ({ status: 500, body: {} }) }));
  const ok = results.every(result => result.ok);
  const passed = results.reduce((sum, result) => sum + Object.values(result.checks).filter(value => value === 'ok').length, 0);
  const total = results.reduce((sum, result) => sum + Object.keys(result.checks).length, 0);
  console.log(JSON.stringify({ app: appDir, version, ok, results }, null, 2));
  console.log(`smoke-desktop: ${ok ? 'PASS' : 'FAIL'} (${passed}/${total} checks, ${results.length} starts)`);
  process.exitCode = ok ? 0 : 1;
})().catch(error => { console.error(error); process.exit(1); });
