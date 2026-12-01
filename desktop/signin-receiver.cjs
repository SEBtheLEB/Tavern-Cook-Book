'use strict';
// Google sign-in through the system browser, returning to a one-time loopback receiver (RFC 8252).
// Ported from STL Workshop's live preview (STL Engine editor/integrations/web-app/signin.cjs), which
// the Cook Book's sign-in page already returns to: http://127.0.0.1:<port>/stl-workshop/auth/<nonce>
// (src/utils/desktopShell.ts isAllowedDesktopReturnUrl). The app checks the credential's issuer,
// audience, verified email and expiry; the backend still verifies the signature. The credential is
// handed to the page in memory and never written to disk. The browser is sent straight on from the
// address that carried the credential to one that carries nothing (`<path>/done`), so the credential
// is not what the tab shows, reloads or keeps in its history.
const http = require('node:http');
const crypto = require('node:crypto');

const JWT = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
// The Cook Book's Google sign-in. The client id is public (it is in the sign-in page's own source).
const GOOGLE_SIGN_IN = Object.freeze({
  credentialParam: 'credential',
  issuers: Object.freeze(['accounts.google.com', 'https://accounts.google.com']),
  audiences: Object.freeze(['55508806253-p292f7oom6s1do0f9er1unfhi0mjjaen.apps.googleusercontent.com']),
});

function credentialClaims(token, signIn = GOOGLE_SIGN_IN, now = Date.now()) {
  if (typeof token !== 'string' || token.length > 8192 || !JWT.test(token)) throw Error('The browser did not return a sign-in credential.');
  let claims;
  try { claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')); } catch { throw Error('The sign-in credential is unreadable.'); }
  if (!claims || typeof claims !== 'object' || Array.isArray(claims)) throw Error('The sign-in credential is unreadable.');
  if (!signIn.issuers.includes(String(claims.iss || ''))) throw Error('The sign-in credential came from an unexpected issuer.');
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audiences.some(audience => signIn.audiences.includes(String(audience)))) throw Error('The sign-in credential was issued for a different application.');
  const email = String(claims.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !(claims.email_verified === true || claims.email_verified === 'true')) throw Error('The sign-in credential has no verified email.');
  const exp = Number(claims.exp) * 1000;
  if (!Number.isFinite(exp) || exp <= now + 60000) throw Error('The sign-in credential has expired. Sign in again.');
  return { email, name: typeof claims.name === 'string' ? claims.name.slice(0, 200) : '', exp };
}

const escapeHtml = text => String(text).replace(/[<>&"']/g, '');
const PAGE = (title, body) => '<!doctype html><html><head><meta charset="utf-8"><title>' + escapeHtml(title) + '</title></head>'
  + '<body style="font:15px Georgia,Cambria,serif;background:linear-gradient(135deg,#f2dfb8,#fbf0d2 48%,#d9b675);color:#2e1d12;display:grid;place-items:center;height:100vh;margin:0">'
  + '<main style="max-width:440px;border:1px solid rgba(126,82,28,.36);border-radius:18px;background:#fff8e2;padding:28px 30px;text-align:center;box-shadow:0 24px 70px rgba(64,35,12,.28)">'
  + '<h1 style="font-size:20px;margin:0 0 10px">' + escapeHtml(title) + '</h1><p style="margin:0;color:#6f4314;font-family:Segoe UI,sans-serif;font-size:14px">' + escapeHtml(body) + '</p></main></body></html>';

const PAGE_HEADERS = Object.freeze({ 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });

/**
 * Starts a receiver on a free loopback port. Resolves `{returnUrl, close}` once it listens.
 * It takes the credential from exactly one request, on its own unguessable path, and answers that
 * request with a redirect to `<path>/done`, an address with no credential in it. That page is
 * shown once (or not at all, after `doneWaitMs`) and then the receiver closes. `onCredential` and
 * `onError` run at most once between them.
 */
async function startReceiver({ signIn = GOOGLE_SIGN_IN, onCredential, onError, timeoutMs = 10 * 60 * 1000, doneWaitMs = 15 * 1000, now = Date.now } = {}) {
  const nonce = crypto.randomBytes(24).toString('base64url');
  const pathname = '/stl-workshop/auth/' + nonce;
  const donePath = pathname + '/done';
  let done = false;
  // The page waiting at `donePath` once the credential address has been used.
  let outcome = null;
  let doneTimer = null;
  const server = http.createServer((request, response) => {
    let url;
    try { url = new URL(request.url, 'http://127.0.0.1'); } catch { url = null; }
    // Only when addressed as 127.0.0.1 (no other name may reach it).
    const addressed = request.method === 'GET' && url && request.headers.host === '127.0.0.1:' + server.address().port;
    if (addressed && outcome && url.pathname === donePath) {
      const page = outcome;
      outcome = null;
      response.writeHead(page.status, PAGE_HEADERS);
      response.end(page.html);
      close();
      return;
    }
    // Only this path, and only once.
    if (done || !addressed || url.pathname !== pathname) {
      response.writeHead(404, { 'content-type': 'text/plain' });
      response.end('Not found.');
      return;
    }
    done = true;
    let credential = null;
    let failure = null;
    try {
      const token = url.searchParams.get(signIn.credentialParam) || '';
      credential = { token, ...credentialClaims(token, signIn, now()) };
      outcome = { status: 200, html: PAGE('Signed in to The Tavern Cook Book', 'You can close this tab and return to the app.') };
    } catch (error) {
      failure = error;
      outcome = { status: 400, html: PAGE('Sign-in was not completed', error.message) };
    }
    // This address has the credential in it. The browser is sent on at once, so what it shows,
    // reloads and remembers is the address of the page that follows.
    response.writeHead(303, { location: donePath, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'content-length': '0' });
    response.end();
    doneTimer = setTimeout(close, doneWaitMs);
    doneTimer.unref();
    if (credential) onCredential?.(credential); else onError?.(failure);
  });
  const timer = setTimeout(() => {
    if (done) return;
    done = true;
    onError?.(Error('Sign-in timed out. Start the sign-in again.'));
    close();
  }, timeoutMs);
  timer.unref();
  function close() {
    clearTimeout(timer);
    clearTimeout(doneTimer);
    outcome = null;
    setImmediate(() => { server.closeAllConnections?.(); server.close(); });
  }
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  return { returnUrl: 'http://127.0.0.1:' + server.address().port + pathname, close: () => { done = true; close(); } };
}

module.exports = { GOOGLE_SIGN_IN, credentialClaims, startReceiver };
