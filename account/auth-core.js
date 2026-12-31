/**
 * OPEN-VERSE Account Module — Core Auth
 * Platform-agnostic OAuth 2.0 state, listeners, and session lifecycle.
 *
 * Scopes: openid, email, profile, https://www.googleapis.com/auth/drive.appdata
 *
 * The platform adapter (web / desktop / mobile) is responsible for obtaining
 * the OAuth access token and ID token, then calling setSession(). The core
 * handles in-memory state, listeners, scoped cache scoping, and logout.
 */

import {
  GOOGLE_SCOPES,
  cacheKeyFor,
} from './config.js';

// Auth state
let currentUser = null;
let accessToken = null;
let idToken = null;
let authListeners = [];

/**
 * Decode JWT payload (client-side info only, no signature verification).
 */
function decodeJwtPayload(token) {
  const base64Url = token.split('.')[1];
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const jsonPayload = decodeURIComponent(
    atob(base64)
      .split('')
      .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
      .join('')
  );
  return JSON.parse(jsonPayload);
}

/**
 * Set the authenticated session from a platform adapter.
 * Called after the platform obtains an access token and ID token from Google.
 */
export function setSession({ user, accessToken: token, idToken: idTok }) {
  currentUser = {
    sub: user.sub,
    email: user.email,
    name: user.name,
    given_name: user.given_name,
    family_name: user.family_name,
    picture: user.picture,
    locale: user.locale,
    id_token: idTok,
    issued_at: user.iat,
    expires_at: user.exp,
  };
  accessToken = token;
  idToken = idTok;
  notifyAuthListeners('authenticated', {
    user: currentUser,
    accessToken,
  });
}

/**
 * Get current authenticated user.
 */
export function getCurrentUser() {
  return currentUser;
}

/**
 * Get current access token for Drive API calls.
 */
export function getAccessToken() {
  return accessToken;
}

/**
 * Get ID token.
 */
export function getIdToken() {
  return idToken;
}

/**
 * Check whether a Google account is currently signed in.
 */
export function isAuthenticated() {
  return currentUser != null && accessToken != null;
}

/**
 * Subscribe to auth state changes.
 * Callback receives (phase, payload) where phase is 'authenticated' | 'signed-out' | 'switched'.
 * Returns an unsubscribe function.
 */
export function onAuthChange(listener) {
  authListeners.push(listener);
  return () => {
    authListeners = authListeners.filter((l) => l !== listener);
  };
}

function notifyAuthListeners(phase, payload) {
  const listeners = [...authListeners];
  for (const listener of listeners) {
    try {
      listener(phase, payload);
    } catch (err) {
      // A listener must never break auth state changes.
      console.error('OPEN-VERSE auth listener error:', err);
    }
  }
}

/**
 * Sign out: clear session and notify listeners.
 */
export function signOut() {
  const previousUser = currentUser;
  currentUser = null;
  accessToken = null;
  idToken = null;
  notifyAuthListeners('signed-out', { user: previousUser });
}

/**
 * Switch to a different account: sign out, then set the new session.
 */
export function switchAccount({ user, accessToken: token, idToken: idTok }) {
  signOut();
  setSession({ user, accessToken: token, idToken: idTok });
}
