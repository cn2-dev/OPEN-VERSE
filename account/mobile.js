/**
 * OPEN-VERSE Account Module — Mobile Adapter (React Native)
 *
 * Google OAuth 2.0 sign-in for React Native mobile (Android & iOS).
 * Uses the system browser for authorization and the OPEN-VERSE token
 * exchange endpoint (website/api/auth/google/token.js) to exchange codes
 * for tokens server-side.
 *
 * The app must:
 *   1. Register a deep-link handler for `openverse://oauth2redirect`
 *   2. Call initMobileAuth() on startup
 *   3. Use signIn() / signOut() from the UI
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

import {
  ANDROID_WEB_CLIENT_ID,
  IOS_CLIENT_ID,
  GOOGLE_SCOPES,
} from './config.js';

import { Platform } from 'react-native'
import * as WebBrowser from 'expo-web-browser'

let mobileAuthInitialized = false;

/**
 * Platform-specific client ID.
 */
function getClientId() {
  if (Platform.OS === 'android') return ANDROID_WEB_CLIENT_ID
  if (Platform.OS === 'ios') return IOS_CLIENT_ID
  return ''
}

const TOKEN_EXCHANGE_URL =
  process.env.OPENVERSE_GOOGLE_TOKEN_EXCHANGE_URL ||
  'https://open-verse.go-live.me/api/auth/google/token'

const REDIRECT_URI = Platform.OS === 'ios'
  ? 'openverse://oauth2redirect'
  : 'org.dev.cn2.openverse.oauth2redirect'

/**
 * Initialize mobile auth. Call once at app startup.
 */
export function initMobileAuth() {
  if (mobileAuthInitialized) return
  mobileAuthInitialized = true
  WebBrowser.maybeCompleteAuthSession()
}

/**
 * Start Google Sign-In via the system browser.
 * Resolves with { user, accessToken, idToken } on success.
 */
export async function signIn() {
  const clientId = getClientId()
  if (!clientId) {
    throw new Error(
      `Google OAuth client ID not configured for ${Platform.OS}. Set ANDROID_WEB_CLIENT_ID or IOS_CLIENT_ID in account/config.js.`
    )
  }

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    scope: GOOGLE_SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'select_account',
  })

  const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`

  const result = await WebBrowser.openAuthSessionAsync(authUrl, REDIRECT_URI)

  if (result.type === 'success' && result.code) {
    const tokens = await exchangeCodeForTokens(result.code)
    setSession({ user: tokens.user, accessToken: tokens.accessToken, idToken: tokens.idToken })
    return tokens
  }

  throw new Error('Google sign-in was cancelled or failed')
}

/**
 * Sign out of Google.
 */
export async function signOut() {
  coreSignOut()
  clearAllScopedCaches()
}

/**
 * Get the current Google account status.
 */
export function getStatus() {
  return {
    isAuthenticated: isAuthenticated(),
    user: getCurrentUser(),
    hasAccessToken: Boolean(getAccessToken()),
  }
}

/**
 * Subscribe to Google account changes.
 */
export function onGoogleAccountChange(listener) {
  return onAuthChange(listener)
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
}

/**
 * Exchange an authorization code for tokens via the server-side endpoint.
 */
async function exchangeCodeForTokens(code) {
  const res = await fetch(TOKEN_EXCHANGE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  })

  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`Token exchange failed: ${res.status} ${text}`)
  }

  const data = await res.json()
  return {
    accessToken: data.access_token,
    idToken: data.id_token,
    user: data.user ?? data.profile ?? null,
  }
}
