'use strict';
// Only for scripts/smoke-desktop.cjs. desktop/main.cjs loads this when all three hold: the run is
// hidden, the app address is a loopback stand-in, and TAVERN_COOKBOOK_SMOKE_REPORT names a file.
// It looks at the loaded window from the inside, writes what it found to that file and quits.
// It records names and counts only: never a ticket, token, cookie value or credential.
const fs = require('node:fs');
const { SIGNON_VARIABLES } = require('./signon-env.cjs');

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
// How long the page gets to start before it is looked at (a real Cook Book page needs longer than the stand-in).
const START_DELAY_MS = Math.max(200, Math.min(20000, Number(process.env.TAVERN_COOKBOOK_SMOKE_WAIT_MS) || 600));

function create({ file, app, policy, diagnostics, hidden, version, getWindow, getSession }) {
  let started = false, finished = false;

  function finish(report) {
    if (finished) return;
    finished = true;
    try { fs.writeFileSync(file, JSON.stringify({ writtenAt: new Date().toISOString(), ...report }, null, 2)); } catch { /* the smoke script reports the missing file */ }
    setTimeout(() => app.quit(), 150);
  }

  async function run() {
    if (started || finished) return;
    started = true;
    const window = getWindow();
    try {
      const contents = window.webContents;
      // Let the page's own start-up (its session request) happen first.
      await wait(START_DELAY_MS);
      const page = await contents.executeJavaScript(`(async () => {
        const host = window.stlDesktopHost;
        const methods = ['requestSession', 'onSession', 'signIn', 'onCredential', 'signOut', 'accountLink'];
        return {
          bridge: host ? {
            version: host.version, appId: host.appId, shell: host.shell, appVersion: host.appVersion,
            frozen: Object.isFrozen(host), methods: methods.filter(name => typeof host[name] === 'function'),
          } : null,
          session: host ? await host.requestSession() : null,
          accountLink: host ? await host.accountLink() : null,
          workshopHost: typeof window.stlWorkshopHost,
          node: { require: typeof require, process: typeof process, module: typeof module },
          marker: document.documentElement.getAttribute('data-tavern-stand-in') || '',
          documentTitle: document.title,
          signInScreen: !!document.querySelector('.access-gate'),
          launcherLinkNotice: (document.querySelector('.access-launcher-link') || {}).textContent || '',
          signInButton: ((document.querySelector('.access-desktop-auth button') || {}).textContent || '').trim(),
        };
      })()`, true);

      // Leaving the app's origin must be refused, both ways a page can try it.
      const before = contents.getURL();
      const refusedBefore = diagnostics.refused.length, heldBefore = diagnostics.held.length;
      const popup = await contents.executeJavaScript(`(() => {
        const opened = window.open('https://example.invalid/tavern-smoke-popup');
        const insecure = window.open('http://example.invalid/tavern-smoke-insecure');
        return { popup: opened === null, insecure: insecure === null };
      })()`, true);
      await contents.executeJavaScript(`window.location.assign('https://example.invalid/tavern-smoke-leave'); true`, true);
      await wait(500);
      const after = contents.getURL();
      const signIn = await contents.executeJavaScript('window.stlDesktopHost ? window.stlDesktopHost.signIn() : null', true);

      const cookies = await getSession().cookies.get({ url: policy.origin });
      finish({
        ok: true,
        version,
        hidden,
        visible: window.isVisible(),
        appOrigin: policy.origin,
        loadedUrl: before,
        title: window.getTitle(),
        page,
        signOn: { ...diagnostics.signOn },
        // The Launcher's variables that are still in this process's environment: must be none.
        environment: SIGNON_VARIABLES.filter(name => Object.prototype.hasOwnProperty.call(process.env, name)),
        external: {
          windowOpenDenied: popup.popup && popup.insecure,
          stayedOnApp: policy.isAppUrl(after) && after === before,
          urlAfterLeaving: after,
          refused: diagnostics.refused.slice(refusedBefore),
          // What a visible run would have handed to the system browser. A hidden run opens nothing.
          heldForBrowser: diagnostics.held.slice(heldBefore),
          signInAnswer: signIn,
        },
        cookieNames: cookies.map(cookie => cookie.name).sort(),
        userData: app.getPath('userData'),
      });
    } catch (error) {
      finish({ ok: false, error: String(error && error.message || error) });
    }
  }

  function fail(reason) {
    finish({ ok: false, error: reason, signOn: { ...diagnostics.signOn } });
  }

  /** The app's own "not connected" page is showing: record that it is, and what is on it. */
  async function offline() {
    if (started || finished) return;
    started = true;
    const window = getWindow();
    try {
      const contents = window.webContents;
      const page = await contents.executeJavaScript(`({
        hash: window.location.hash,
        protocol: window.location.protocol,
        shown: [...document.querySelectorAll('section')].filter(section => getComputedStyle(section).display !== 'none').map(section => section.id),
        retryButton: !!document.querySelector('#offline [data-action="retry"]'),
        scripts: document.scripts.length,
        desktopHost: typeof window.stlDesktopHost,
      })`, true);
      finish({
        ok: false, error: 'The Cook Book page could not be loaded.', offline: page, hidden, visible: window.isVisible(), title: window.getTitle(),
        signOn: { ...diagnostics.signOn },
        environment: SIGNON_VARIABLES.filter(name => Object.prototype.hasOwnProperty.call(process.env, name)),
      });
    } catch (error) {
      fail(String(error && error.message || error));
    }
  }

  // Never leave a hidden process behind if the page does not load at all.
  const guard = setTimeout(() => fail('The window did not finish loading within 45 seconds.'), 45000);
  guard.unref();

  return { run, fail, offline };
}

module.exports = { create };
