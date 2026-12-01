'use strict';
// The STL Launcher's single sign-on hand-over (docs/desktop-app.md). The Launcher starts the app
// with a one-time ticket in its environment. It is read once, removed from the environment at
// once (so no process this app starts can inherit it), kept in memory only and never logged.
// Pure: tested with plain Node (tests/desktop-shell.test.ts).

const { APP_ID } = require('./app-url.cjs');

const SIGNON_VARIABLES = [
  'STL_APP_SIGNON_TICKET',
  'STL_APP_SIGNON_EXPIRES_AT',
  'STL_APP_SIGNON_ISSUER',
  'STL_APP_ID',
  'STL_APP_CHANNEL',
  'STL_ACCOUNT_NAME',
];
// Same shape the backend accepts (server/stlSignOn.ts).
const TICKET = /^[A-Za-z0-9._~+/=-]{16,4096}$/;

/** A time from the Launcher: ISO text, or seconds / milliseconds since the epoch. 0 = unreadable. */
function parseTime(value) {
  const text = String(value ?? '').trim();
  if (!text) return 0;
  if (/^\d+(\.\d+)?$/.test(text)) {
    const number = Number(text);
    return number > 1e11 ? Math.floor(number) : Math.floor(number * 1000);
  }
  const parsed = Date.parse(text);
  return Number.isFinite(parsed) ? parsed : 0;
}

const short = (value, length) => String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, length);

/**
 * Takes the sign-on variables out of `env` (they are always deleted) and answers
 * `{ticket, reason, accountName, channel, issuer, expiresAt}`. `ticket` is '' when there is
 * nothing usable; `reason` then says why: none, malformed, other-app or expired.
 */
function takeSignOnEnvironment(env = process.env, now = Date.now()) {
  const raw = {};
  for (const name of SIGNON_VARIABLES) {
    raw[name] = env[name];
    delete env[name];
  }
  const result = {
    ticket: '', reason: 'none',
    accountName: short(raw.STL_ACCOUNT_NAME, 200), channel: short(raw.STL_APP_CHANNEL, 40), issuer: short(raw.STL_APP_SIGNON_ISSUER, 200),
    expiresAt: parseTime(raw.STL_APP_SIGNON_EXPIRES_AT),
  };
  const ticket = typeof raw.STL_APP_SIGNON_TICKET === 'string' ? raw.STL_APP_SIGNON_TICKET.trim() : '';
  if (!ticket) return result;
  if (!TICKET.test(ticket)) return { ...result, reason: 'malformed' };
  const appId = short(raw.STL_APP_ID, 80);
  if (appId && appId !== APP_ID) return { ...result, reason: 'other-app' };
  if (result.expiresAt && result.expiresAt <= now) return { ...result, reason: 'expired' };
  return { ...result, ticket, reason: 'ready' };
}

/** What the backend's answer to `POST /api/session?mode=signon` means for the app. */
function readSignOnAnswer(status, body, fallbackName = '') {
  const answer = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const text = (value, length) => (typeof value === 'string' ? value.trim().slice(0, length) : '');
  if (status === 200 && answer.ok === true && text(answer.email, 254).includes('@')) {
    const email = text(answer.email, 254).toLowerCase();
    const role = ['admin', 'editor', 'freelancer', 'viewer'].includes(answer.role) ? answer.role : '';
    // Without a role the page would have nothing to open with; it then signs in on its own.
    if (!role) return { outcome: 'failed' };
    return {
      outcome: 'signed-in',
      session: { type: 'stl-workshop-session', appId: APP_ID, user: { email, name: text(answer.name, 200) || email, role } },
    };
  }
  if (status === 200 && answer.needsLink === true && text(answer.linkToken, 2048)) {
    const expiresAt = Date.parse(text(answer.linkTokenExpiresAt, 40));
    return {
      outcome: 'needs-link',
      link: {
        token: text(answer.linkToken, 2048),
        name: text(answer.account && answer.account.name, 200) || fallbackName,
        expiresAt: Number.isFinite(expiresAt) ? expiresAt : 0,
      },
    };
  }
  return { outcome: 'failed' };
}

module.exports = { SIGNON_VARIABLES, takeSignOnEnvironment, readSignOnAnswer, parseTime };
