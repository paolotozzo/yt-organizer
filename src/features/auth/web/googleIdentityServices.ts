/**
 * Google Identity Services (GIS), Google's sign-in library for websites. The web app uses its
 * "code" model in a popup: Google shows its account chooser and consent screen, then hands the
 * page a one-time code that VidBento's server swaps for tokens (see webSessionApi.ts).
 */

const GOOGLE_IDENTITY_SERVICES_URL = 'https://accounts.google.com/gsi/client';

type CodeResponse = { code?: string; scope?: string; error?: string; error_description?: string };
type PopupError = { type: 'popup_failed_to_open' | 'popup_closed' | 'unknown' };

type CodeClient = { requestCode: () => void };

type GoogleOAuth2 = {
  initCodeClient: (config: {
    client_id: string;
    scope: string;
    ux_mode: 'popup';
    prompt?: string;
    callback: (response: CodeResponse) => void;
    error_callback?: (error: PopupError) => void;
  }) => CodeClient;
};

type GoogleIdentityWindow = Window & { google?: { accounts?: { oauth2?: GoogleOAuth2 } } };

export type SignInCodeResult =
  | { status: 'code'; code: string }
  | { status: 'cancelled' }
  | { status: 'popupBlocked' }
  | { status: 'failed'; reason: string };

let libraryLoad: Promise<GoogleOAuth2> | null = null;

function readLoadedLibrary(): GoogleOAuth2 | null {
  return (window as GoogleIdentityWindow).google?.accounts?.oauth2 ?? null;
}

/**
 * Starts loading the library, once. Call it early (when the app starts): a sign-in popup only
 * opens straight from a click, so the library must be ready before the person clicks.
 */
export function loadGoogleIdentityServices(): Promise<GoogleOAuth2> {
  const loadedLibrary = readLoadedLibrary();

  if (loadedLibrary) {
    return Promise.resolve(loadedLibrary);
  }

  libraryLoad ??= new Promise<GoogleOAuth2>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = GOOGLE_IDENTITY_SERVICES_URL;
    script.async = true;
    script.onload = () => {
      const library = readLoadedLibrary();

      if (library) {
        resolve(library);
      } else {
        reject(new Error('Google Identity Services loaded without its OAuth library'));
      }
    };
    script.onerror = () => reject(new Error('Could not load Google Identity Services'));
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    // Tried again on the next sign-in, e.g. once the network is back.
    libraryLoad = null;
    throw error;
  });

  return libraryLoad;
}

/**
 * Opens Google's sign-in popup and resolves with the one-time code. Call it straight from a
 * click: when the library is already loaded, the popup opens before this function first awaits,
 * which browsers require. `prompt: 'consent'` makes Google send a refresh token every time, even
 * to an account that granted access before, so the sign-in can last beyond one hour.
 */
export function requestSignInCode(
  clientId: string,
  scopes: readonly string[],
): Promise<SignInCodeResult> {
  const loadedLibrary = readLoadedLibrary();

  if (loadedLibrary) {
    return openCodePopup(loadedLibrary, clientId, scopes);
  }

  return loadGoogleIdentityServices().then((library) => openCodePopup(library, clientId, scopes));
}

function openCodePopup(
  library: GoogleOAuth2,
  clientId: string,
  scopes: readonly string[],
): Promise<SignInCodeResult> {
  return new Promise((resolve) => {
    const client = library.initCodeClient({
      client_id: clientId,
      scope: scopes.join(' '),
      ux_mode: 'popup',
      prompt: 'consent',
      callback: (response) => resolve(toSignInCodeResult(response)),
      error_callback: (error) =>
        resolve(
          error.type === 'popup_failed_to_open'
            ? { status: 'popupBlocked' }
            : error.type === 'popup_closed'
              ? { status: 'cancelled' }
              : { status: 'failed', reason: error.type },
        ),
    });
    client.requestCode();
  });
}

function toSignInCodeResult(response: CodeResponse): SignInCodeResult {
  if (response.code) {
    return { status: 'code', code: response.code };
  }

  if (response.error === 'access_denied') {
    return { status: 'cancelled' };
  }

  return { status: 'failed', reason: response.error ?? 'no code' };
}
