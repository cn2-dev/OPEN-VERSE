/**
 * OPEN-VERSE Account Module — Desktop Adapter (Electron)
 *
 * Google OAuth 2.0 sign-in for the Electron desktop app. The renderer asks
 * the main process to open the system browser to Google's OAuth URL, handle
 * the loopback redirect, and exchange the code for tokens via the OPEN-VERSE
 * token exchange endpoint (website/api/auth/google/token.js). The main
 * process never sees the user's Google password — only the authorization
 * code flows through the browser, and tokens are exchanged server-side.
 *
 * Register IPC handlers in electron/main.ts via registerGoogleAccountIpc().
 * Expose this API to the renderer via electron/preload.ts contextBridge as
 * window.hermesDesktop.googleAccount.
 */

import {
  setSession,
  signOut as coreSignOut,
  switchAccount as coreSwitchAccount,
  isAuthenticated,
  getCurrentUser,
  getAccessToken,
  getIdToken,
  onAuthChange,
} from './auth-core.js';

import {
  readChats,
  writeChats,
  appendChat,
  updateChat,
  deleteChat,
  listChats,
  initDriveStorage,
  clearScopedCache,
  clearAllScopedCaches,
} from './drive-storage.js';

import { DESKTOP_GOOGLE_CLIENT_ID } from './config.js';

let desktopAuthInitialized = false;

/**
 * The OAuth API bridge, set by the desktop preload/main-process integration.
 * Each method delegates to the main process via window.hermesDesktop.googleAccount.
 */
let desktopOAuthApi = null;

/**
 * Set the OAuth API bridge (called from preload.ts or main process setup).
 */
export function setOAuthApi(api) {
  desktopOAuthApi = api;
}

/**
 * Initialize desktop auth. Call once at app startup (renderer process).
 * No gsi/client script needed — the main process handles the OAuth flow.
 */
export function initDesktopAuth() {
  if (desktopAuthInitialized) return;
  desktopAuthInitialized = true;
}

/**
 * Start Google Sign-In. Opens the system browser to Google's account chooser.
 * Resolves with { user, accessToken, idToken } on success.
 */
export async function signIn() {
  if (!desktopOAuthApi || !desktopOAuthApi.signIn) {
    throw new Error('Desktop Google OAuth API is not initialized. Register googleAccount IPC in main.ts and expose via preload.ts.');
  }
  const result = await desktopOAuthApi.signIn();
  if (result && result.user && result.accessToken) {
    setSession({ user: result.user, accessToken: result.accessToken, idToken: result.idToken });
  }
  return result;
}

/**
 * Sign out: revoke tokens and clear session.
 */
export async function signOut() {
  if (desktopOAuthApi && desktopOAuthApi.signOut) {
    try {
      await desktopOAuthApi.signOut();
    } catch (err) {
      // Sign-out should not fail the app even if revocation fails.
      console.error('OPEN-VERSE Google sign-out revocation error:', err);
    }
  }
  coreSignOut();
  clearAllScopedCaches();
}

/**
 * Get the current Google account status (signed-in user or null).
 */
export function getStatus() {
  return {
    isAuthenticated: isAuthenticated(),
    user: getCurrentUser(),
    hasAccessToken: Boolean(getAccessToken()),
  };
}

/**
 * Subscribe to Google account changes.
 */
export function onGoogleAccountChange(listener) {
  return onAuthChange(listener);
}

/**
 * Drive appDataFolder persistence (re-exported for convenience).
 */
export {
  readChats,
  writeChats,
  appendChat,
  updateChat,
  deleteChat,
  listChats,
  initDriveStorage,
  clearScopedCache,
  clearAllScopedCaches,
};

/**
 * Client ID for this platform (desktop). Empty until the operator sets
 * DESKTOP_GOOGLE_CLIENT_ID in account/config.js or via env.
 */
export function getClientId() {
  return DESKTOP_GOOGLE_CLIENT_ID;
}
