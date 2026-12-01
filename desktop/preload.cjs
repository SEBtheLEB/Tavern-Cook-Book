'use strict';
// The desktop app's only bridge into the page: window.stlDesktopHost (docs/desktop-app.md).
// It is given to pages of the Cook Book's own origin and to nothing else. No Node, file system
// or Electron APIs reach the page; sign-on tickets and link tokens stay in the main process.
const { contextBridge, ipcRenderer } = require('electron');

const argument = name => {
  const prefix = name + '=';
  const found = process.argv.find(value => typeof value === 'string' && value.startsWith(prefix));
  return found ? found.slice(prefix.length) : '';
};
const appOrigin = argument('--tavern-origin');
const appVersion = argument('--tavern-app-version');

/** A subscribe function for one channel; it answers an unsubscribe function. */
const channel = name => {
  const listeners = new Set();
  ipcRenderer.on(name, (_event, value) => {
    for (const listener of listeners) { try { listener(value); } catch { /* one listener must not stop the others */ } }
  });
  return listener => {
    if (typeof listener !== 'function') return () => {};
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  };
};

if (appOrigin && window.location.origin === appOrigin) {
  const host = {
    version: 1,
    appId: 'tavern-cook-book',
    shell: 'electron',
    appVersion,
    /** The session the STL Launcher's sign-on created: {type:"stl-workshop-session", appId, user} or null. */
    requestSession: () => ipcRenderer.invoke('tavern:request-session'),
    onSession: channel('tavern:session'),
    /** Opens the Cook Book's Google sign-in in the system browser. */
    signIn: () => ipcRenderer.invoke('tavern:sign-in'),
    /** The Google credential that sign-in returned (a string), once. */
    onCredential: channel('tavern:credential'),
    /** Forgets the Launcher's session, so it is not handed over again. */
    signOut: () => ipcRenderer.invoke('tavern:sign-out'),
    /** No argument: {pending, name}. {complete: true}: links the waiting STL account to the signed-in member. */
    accountLink: request => ipcRenderer.invoke('tavern:account-link', { complete: !!(request && request.complete === true) }),
  };
  contextBridge.exposeInMainWorld('stlDesktopHost', Object.freeze(host));
} else if (window.location.protocol === 'file:' && /\/desktop\/shell\.html$/.test(window.location.pathname)) {
  // The app's own "opening" and "not connected" page: it has no script of its own.
  const retry = () => ipcRenderer.send('tavern:shell-retry');
  window.addEventListener('click', event => {
    if (event.target && typeof event.target.closest === 'function' && event.target.closest('[data-action="retry"]')) retry();
  });
  window.addEventListener('online', () => { if (window.location.hash === '#offline') retry(); });
}
