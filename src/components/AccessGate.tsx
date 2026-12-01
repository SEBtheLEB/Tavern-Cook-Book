import { useEffect, useRef, useState } from "react";
import stlWorkshopLogo from "../assets/stl-workshop-logo.png";
import type { GoogleAccountUser } from "../types";
import {
  clearGoogleAccount,
  decodeGoogleCredential,
  getAccessGoogleClientId,
  getGoogleUserAccess,
  renderGoogleSignInButton,
  saveGoogleCredential,
  saveAccessGoogleClientId,
  saveGoogleAccount,
  saveAccessUsers
} from "../utils/accessControl";
import { fetchRemoteAppSettings } from "../utils/cloudSync";
import { createAppSession } from "../utils/appSession";
import {
  completeDesktopAccountLink,
  isDesktopBrowserAuthRequest,
  listenForDesktopAuthCredential,
  loadDesktopAccountLink,
  openDesktopSignInInSystemBrowser,
  redirectDesktopBrowserCredential,
  usesExternalBrowserSignIn
} from "../utils/desktopShell";
import { DriveAwareImage } from "./DriveAwareImage";
import { Icon } from "./Icon";

interface AccessGateProps {
  onSignIn: (user: GoogleAccountUser) => void;
}

export function AccessGate({ onSignIn }: AccessGateProps) {
  const buttonRef = useRef<HTMLDivElement | null>(null);
  // The desktop app, the old Tauri wrapper and STL Workshop's Launch Live Cookbook preview send Google sign-in to the system browser.
  const desktopShell = usesExternalBrowserSignIn();
  const desktopBrowserAuthMode = isDesktopBrowserAuthRequest();
  const desktopExternalSignIn = desktopShell && !desktopBrowserAuthMode;
  const missingClientIdOnLoad = !desktopExternalSignIn && !getAccessGoogleClientId();
  const [message, setMessage] = useState(
    desktopExternalSignIn
      ? "Sign in through your browser. This window will unlock when Google sends you back here."
      : missingClientIdOnLoad
        ? ""
        : "Loading Google Sign-In..."
  );
  const [deniedUser, setDeniedUser] = useState<GoogleAccountUser | null>(null);
  const [clientIdDraft, setClientIdDraft] = useState("");
  const [needsClientIdSetup, setNeedsClientIdSetup] = useState(missingClientIdOnLoad);
  const [openingDesktopBrowser, setOpeningDesktopBrowser] = useState(false);
  // Desktop app: the STL Launcher signed an STL account in that is not linked to a Cook Book member yet.
  const [launcherAccountName, setLauncherAccountName] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadDesktopAccountLink().then((status) => {
      if (!cancelled && status.pending) setLauncherAccountName(status.name);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const completeCredentialSignIn = async (credential: string) => {
    const user = decodeGoogleCredential(credential);
    saveGoogleCredential(credential);
    const secureSession = await createAppSession(credential);
    if (!secureSession.ok || secureSession.email !== user.email) {
      throw new Error(secureSession.error || "The secure Cookbook session could not be created.");
    }
    // The server decides who is on the team. The list kept in this browser is only the
    // fallback for when the server could not read the team settings.
    if (secureSession.accessChecked && !secureSession.role) {
      clearGoogleAccount();
      setDeniedUser(user);
      setMessage("");
      return;
    }
    const remoteSettings = await fetchRemoteAppSettings();
    if (remoteSettings.ok && remoteSettings.envelope?.payload?.accessUsers) {
      saveAccessUsers(remoteSettings.envelope.payload.accessUsers);
    }
    const localAccess = getGoogleUserAccess(user.email);
    const access = secureSession.accessChecked && secureSession.role
      ? { email: user.email, role: secureSession.role, label: localAccess?.label || "" }
      : localAccess;
    if (!access) {
      clearGoogleAccount();
      setDeniedUser(user);
      setMessage("");
      return;
    }

    if (desktopBrowserAuthMode && redirectDesktopBrowserCredential(credential)) {
      setMessage("Returning to the desktop app...");
      return;
    }

    // Desktop app: this Google sign-in is the one-time link for the STL Launcher account that is waiting.
    await completeDesktopAccountLink();

    const approvedUser = { ...user, role: access.role };
    saveGoogleAccount(approvedUser);
    onSignIn(approvedUser);
  };

  useEffect(() => {
    if (deniedUser || needsClientIdSetup || desktopExternalSignIn) return;
    let cancelled = false;
    const button = buttonRef.current;
    if (!button) return;

    renderGoogleSignInButton(button, (response) => {
      try {
        if (!response.credential) throw new Error("Google sign-in did not return a credential.");
        void completeCredentialSignIn(response.credential).catch((error) => {
          setMessage(error instanceof Error ? error.message : "Google Sign-In failed. Try again.");
        });
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Google Sign-In failed. Try again.");
      }
    }).then(() => {
      if (!cancelled) setMessage("");
    }).catch((error) => {
      if (cancelled) return;
      const errorMessage = error instanceof Error ? error.message : "Google Sign-In could not load.";
      if (errorMessage.includes("Google OAuth Client ID is missing")) {
        setNeedsClientIdSetup(true);
      }
      setMessage(errorMessage);
    });

    return () => {
      cancelled = true;
    };
  }, [deniedUser, desktopExternalSignIn, needsClientIdSetup, onSignIn]);

  useEffect(() => {
    if (!desktopExternalSignIn || deniedUser) return;
    let disposed = false;
    let cleanup = () => {};

    setMessage("Sign in through your browser. This window will unlock when Google sends you back here.");
    void listenForDesktopAuthCredential(
      (credential) => {
        try {
          void completeCredentialSignIn(credential).catch((error) => {
            setMessage(error instanceof Error ? error.message : "Desktop sign-in failed. Try again.");
          });
        } catch (error) {
          setMessage(error instanceof Error ? error.message : "Desktop sign-in failed. Try again.");
        }
      },
      (errorMessage) => setMessage(errorMessage)
    ).then((unlisten) => {
      if (disposed) {
        unlisten();
        return;
      }
      cleanup = unlisten;
    });

    return () => {
      disposed = true;
      cleanup();
    };
  }, [deniedUser, desktopExternalSignIn, onSignIn]);

  if (deniedUser) {
    return (
      <main className="access-gate">
        <section className="access-card access-denied-card">
          <div className="access-card-icon has-image">
            <DriveAwareImage src={stlWorkshopLogo} alt="STL Productionz" />
          </div>
          <p className="access-eyebrow">Access Denied</p>
          <h1 className="font-display">STL Productionz</h1>
          <p>You do not have access to this Cook Book. Please contact Sebastien to be added.</p>
          <div className="access-user-preview">
            {deniedUser.picture ? <DriveAwareImage src={deniedUser.picture} alt="" /> : <Icon name="UserRound" className="h-5 w-5" />}
            <div>
              <strong>{deniedUser.name}</strong>
              <span>{deniedUser.email}</span>
            </div>
          </div>
          <button
            className="button-frame access-button"
            onClick={() => {
              clearGoogleAccount();
              setDeniedUser(null);
              setMessage("Choose an approved Google account.");
            }}
          >
            Try Another Account
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="access-gate">
      <section className="access-card">
        <div className="access-card-icon has-image">
          <DriveAwareImage src={stlWorkshopLogo} alt="STL Productionz" />
        </div>
        <p className="access-eyebrow">Team Cook Book</p>
        <h1 className="font-display">STL Productionz</h1>
        <p>Sign in with Google to open The Tavern Cook Book.</p>
        {launcherAccountName !== null && (
          <p className="access-launcher-link">
            Signed in to STL Launcher{launcherAccountName ? <> as <strong>{launcherAccountName}</strong></> : null}. Sign in with
            Google once to link your Cook Book account.
          </p>
        )}
        {desktopExternalSignIn ? (
          <div className="access-desktop-auth">
            <button
              className="button-frame access-button"
              disabled={openingDesktopBrowser}
              onClick={async () => {
                setOpeningDesktopBrowser(true);
                try {
                  const openedInSystemBrowser = await openDesktopSignInInSystemBrowser();
                  setMessage(
                    openedInSystemBrowser
                      ? "Finish Google sign-in in your browser. You will be returned here automatically."
                      : "Your browser should be open. Finish Google sign-in there, then return to this app."
                  );
                } catch (error) {
                  setMessage(error instanceof Error ? error.message : "Could not open Google sign-in in your browser.");
                } finally {
                  setOpeningDesktopBrowser(false);
                }
              }}
            >
              <Icon name="ExternalLink" className="h-4 w-4" />
              {openingDesktopBrowser ? "Opening Browser..." : "Sign in with Google in Browser"}
            </button>
            <small>
              Google opens outside the desktop app, then sends you back here when sign-in is complete.
            </small>
          </div>
        ) : needsClientIdSetup ? (
          <form
            className="access-client-setup"
            onSubmit={(event) => {
              event.preventDefault();
              try {
                saveAccessGoogleClientId(clientIdDraft);
                setNeedsClientIdSetup(false);
                setMessage("Loading Google Sign-In...");
              } catch (error) {
                setMessage(error instanceof Error ? error.message : "Could not save the OAuth Client ID.");
              }
            }}
          >
            <label>
              <span>Google OAuth Client ID</span>
              <input
                value={clientIdDraft}
                onChange={(event) => setClientIdDraft(event.target.value)}
                placeholder="1234567890-abc.apps.googleusercontent.com"
                autoComplete="off"
              />
            </label>
            <button className="button-frame access-button" type="submit">
              Save Sign-In ID
            </button>
            <small>
              Use the OAuth Client ID from Google Cloud, not the client secret. Add this Vercel domain to the OAuth
              Authorized JavaScript origins.
            </small>
          </form>
        ) : (
          <div ref={buttonRef} className="access-google-button" />
        )}
        {message && <span className="access-message">{message}</span>}
      </section>
    </main>
  );
}
