/**
 * OPEN-VERSE Account Module — Configuration
 * Single source of truth for Google OAuth client IDs and scopes.
 *
 * Platform-specific client IDs:
 *   DESKTOP_GOOGLE_CLIENT_ID — Electron desktop app (loopback OAuth flow)
 *   ANDROID_WEB_CLIENT_ID    — Android (web client ID for offline_access)
 *   IOS_CLIENT_ID            — iOS (client ID from GoogleService-Info.plist)
 *
 * Scopes: openid, email, profile, https://www.googleapis.com/auth/drive.appdata
 *
 * Set the IDs you have from Google Cloud Console. Leave others blank if you
 * only target one platform — each adapter reads only the ID it needs.
 */

export const GOOGLE_SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/drive.appdata',
];

export const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
export const CHATS_FILENAME = 'chats.json';
export const APP_DATA_SPACE = 'appDataFolder';
export const CACHE_PREFIX = 'chats_cache_';

/**
 * Platform-specific Google OAuth 2.0 client IDs.
 */
export const DESKTOP_GOOGLE_CLIENT_ID = ''; // Electron desktop app
export const ANDROID_WEB_CLIENT_ID = '';    // React Native Android (web client ID)
export const IOS_CLIENT_ID = '';             // React Native iOS

/**
 * Back-compat alias: prefer the platform-specific IDs above.
 * Resolves to the first non-empty platform ID, falling back to empty string.
 */
export const GOOGLE_CLIENT_ID =
  DESKTOP_GOOGLE_CLIENT_ID ||
  ANDROID_WEB_CLIENT_ID ||
  IOS_CLIENT_ID ||
  '';

/**
 * Build the scoped cache key for a Google user sub ID.
 */
export function cacheKeyFor(subId) {
  return `${CACHE_PREFIX}${subId}`;
}
