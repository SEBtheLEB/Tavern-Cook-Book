'use strict';
// Which address the desktop app shows, and where its window may go (docs/desktop-app.md).
// Pure: no Electron here, so the rules are tested with plain Node (tests/desktop-shell.test.ts).

const APP_ID = 'tavern-cook-book';
const PRODUCTION_URL = 'https://the-tavern-cook-book.vercel.app';
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

function parse(value) {
  try { return new URL(String(value)); } catch { return null; }
}

function isLoopbackUrl(value) {
  const url = parse(value);
  return !!url && (url.protocol === 'http:' || url.protocol === 'https:') && LOOPBACK_HOSTS.has(url.hostname) && !url.username && !url.password;
}

/**
 * The origin the window loads. Production unless TAVERN_COOKBOOK_URL names a loopback address
 * (development against `npm run dev`, and the smoke test). Any other value is ignored: the app
 * can never be pointed at another site through its environment.
 */
function resolveAppUrl(env = process.env) {
  const requested = String(env.TAVERN_COOKBOOK_URL || '').trim();
  if (requested && isLoopbackUrl(requested)) {
    const origin = new URL(requested).origin;
    return { origin, url: origin + '/', overridden: true, ignored: '' };
  }
  return { origin: PRODUCTION_URL, url: PRODUCTION_URL + '/', overridden: false, ignored: requested };
}

function createPolicy(origin) {
  const appOrigin = new URL(origin).origin;
  const loopback = isLoopbackUrl(appOrigin);

  /** A page of the Cook Book itself: the only thing the window may navigate to. */
  function isAppUrl(value) {
    const url = parse(value);
    return !!url && (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password && url.origin === appOrigin;
  }

  function isAppOrigin(value) {
    const url = parse(value);
    return !!url && url.origin === appOrigin;
  }

  /**
   * The address to hand to the system browser, or '' when it must not be opened at all.
   * HTTPS only, without credentials in the address.
   */
  function externalUrl(value) {
    const url = parse(value);
    if (!url || url.protocol !== 'https:' || url.username || url.password || !url.hostname) return '';
    return url.href;
  }

  /** The sign-in page, opened in the system browser, that returns the credential to `returnUrl`. */
  function signInUrl(returnUrl) {
    const url = new URL('/', appOrigin);
    url.searchParams.set('desktopAuth', '1');
    url.searchParams.set('desktopReturn', returnUrl);
    return url.href;
  }

  /** May this exact sign-in address be opened? HTTPS, or the loopback app during development. */
  function signInUrlAllowed(value) {
    const url = parse(value);
    if (!url || url.origin !== appOrigin || url.searchParams.get('desktopAuth') !== '1') return false;
    return url.protocol === 'https:' || loopback;
  }

  function sessionUrl(mode) {
    const url = new URL('/api/session', appOrigin);
    if (mode) url.searchParams.set('mode', mode);
    return url.href;
  }

  return { origin: appOrigin, loopback, isAppUrl, isAppOrigin, externalUrl, signInUrl, signInUrlAllowed, sessionUrl };
}

module.exports = { APP_ID, PRODUCTION_URL, isLoopbackUrl, resolveAppUrl, createPolicy };
