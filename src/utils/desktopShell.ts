import {
  desktopHost,
  desktopSignInAvailable,
  readDesktopAccountLink,
  workshopHost,
  workshopSignInAvailable,
  type DesktopAccountLinkStatus
} from "./workshopRuntime";

const DESKTOP_AUTH_SCHEME = "stl-tavern-cook-book";
export const DESKTOP_AUTH_RETURN_URL = `${DESKTOP_AUTH_SCHEME}://auth`;
// The one-time loopback receiver of STL Workshop and of the desktop app (RFC 8252 style): http://127.0.0.1:<port>/stl-workshop/auth/<nonce>
const WORKSHOP_AUTH_RETURN_PATH = /^\/stl-workshop\/auth\/[A-Za-z0-9_-]{16,128}$/;

type AuthCredentialHandler = (credential: string) => void;
type AuthErrorHandler = (message: string) => void;

export function isTauriDesktopShell() {
  if (typeof window === "undefined") return false;
  const tauriWindow = window as Window & {
    __TAURI__?: unknown;
    __TAURI_INTERNALS__?: unknown;
  };
  return Boolean(tauriWindow.__TAURI__ || tauriWindow.__TAURI_INTERNALS__);
}

export function isDesktopBrowserAuthRequest() {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("desktopAuth") === "1";
}

export function buildDesktopBrowserSignInUrl() {
  const url = new URL(window.location.href);
  url.searchParams.set("desktopAuth", "1");
  url.searchParams.set("desktopReturn", DESKTOP_AUTH_RETURN_URL);
  url.searchParams.delete("readonly");
  return url.toString();
}

// A host whose bridge opens the sign-in page in the system browser and hands the credential back:
// STL Workshop's Launch Live Cookbook preview, or the desktop app (docs/desktop-app.md).
function browserSignInHost() {
  if (workshopSignInAvailable()) return workshopHost;
  return desktopSignInAvailable() ? desktopHost : null;
}

/** True where reconnecting Google also has to go through the system browser. */
export function hostBrowserSignInAvailable() {
  return Boolean(browserSignInHost());
}

// Google sign-in for the desktop app, the old Tauri wrapper and STL Workshop's live preview happens in the system browser.
export function usesExternalBrowserSignIn() {
  return isTauriDesktopShell() || hostBrowserSignInAvailable();
}

export async function openDesktopSignInInSystemBrowser() {
  const host = browserSignInHost();
  if (host) {
    await host.signIn?.();
    return true;
  }
  const signInUrl = buildDesktopBrowserSignInUrl();
  try {
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(signInUrl);
    return true;
  } catch {
    window.open(signInUrl, "_blank", "noopener,noreferrer");
    return false;
  }
}

export async function listenForDesktopAuthCredential(
  onCredential: AuthCredentialHandler,
  onError: AuthErrorHandler
) {
  const host = browserSignInHost();
  if (host?.onCredential) {
    return host.onCredential((credential) => {
      if (typeof credential === "string" && credential) onCredential(credential);
    });
  }
  if (!isTauriDesktopShell()) return () => {};

  try {
    const { getCurrent, onOpenUrl } = await import("@tauri-apps/plugin-deep-link");
    const handleUrls = (urls: string[] | null) => {
      (urls || []).forEach((url) => {
        const credential = extractDesktopAuthCredential(url);
        if (credential) onCredential(credential);
      });
    };

    handleUrls(await getCurrent().catch(() => null));
    return await onOpenUrl(handleUrls);
  } catch (error) {
    onError(error instanceof Error ? error.message : "Desktop sign-in return could not be started.");
    return () => {};
  }
}

export function redirectDesktopBrowserCredential(credential: string) {
  const returnUrl = getDesktopReturnUrl();
  if (!returnUrl) return false;

  try {
    const url = new URL(returnUrl);
    url.searchParams.set("credential", credential);
    window.location.assign(url.toString());
    return true;
  } catch {
    return false;
  }
}

const NO_ACCOUNT_LINK: DesktopAccountLinkStatus = { pending: false, name: "", linked: false };

/** Desktop app only: is an STL Launcher account waiting to be linked to a Cook Book member? */
export async function loadDesktopAccountLink(): Promise<DesktopAccountLinkStatus> {
  if (!desktopHost) return NO_ACCOUNT_LINK;
  try {
    return readDesktopAccountLink(await desktopHost.accountLink());
  } catch {
    return NO_ACCOUNT_LINK;
  }
}

/**
 * Desktop app only, after a Google sign-in: links the waiting STL Launcher account to the member
 * who just signed in. The app keeps the link token; this page never sees it. Never throws: a
 * link that could not be made only means the Launcher asks again next time.
 */
export async function completeDesktopAccountLink(): Promise<DesktopAccountLinkStatus> {
  if (!desktopHost) return NO_ACCOUNT_LINK;
  try {
    return readDesktopAccountLink(await desktopHost.accountLink({ complete: true }));
  } catch {
    return NO_ACCOUNT_LINK;
  }
}

/** Desktop app only: the app forgets the session the STL Launcher handed over. */
export async function signOutOfDesktopHost() {
  if (!desktopHost) return;
  try {
    await desktopHost.signOut();
  } catch {
    // The page's own sign-out has already ended the Cook Book session.
  }
}

// The credential is only ever returned to the desktop app's scheme or a loopback receiver (STL Workshop or the desktop app).
export function isAllowedDesktopReturnUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol === `${DESKTOP_AUTH_SCHEME}:`) {
      return (url.hostname === "auth" || url.pathname.replace(/^\/+/, "") === "auth") && !url.search && !url.hash;
    }
    if (url.protocol !== "http:" || !url.port || url.username || url.password || url.search || url.hash) return false;
    if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) return false;
    return WORKSHOP_AUTH_RETURN_PATH.test(url.pathname);
  } catch {
    return false;
  }
}

function getDesktopReturnUrl() {
  if (typeof window === "undefined") return "";
  const params = new URLSearchParams(window.location.search);
  const requested = params.get("desktopReturn") || DESKTOP_AUTH_RETURN_URL;
  return isAllowedDesktopReturnUrl(requested) ? requested : "";
}

function extractDesktopAuthCredential(value: string) {
  try {
    const url = new URL(value);
    const isAuthProtocol = url.protocol === `${DESKTOP_AUTH_SCHEME}:`;
    const isAuthTarget = url.hostname === "auth" || url.pathname.replace(/^\/+/, "") === "auth";
    if (!isAuthProtocol || !isAuthTarget) return "";
    return url.searchParams.get("credential") || "";
  } catch {
    return "";
  }
}
