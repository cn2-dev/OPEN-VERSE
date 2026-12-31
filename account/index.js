/**
 * OPEN-VERSE Account Module
 *
 * Google OAuth 2.0 gating + per-user Drive appDataFolder chat persistence.
 *
 * Single source of truth for GOOGLE_CLIENT_ID lives in account/config.js.
 *
 * Platforms:
 *   - Web (Vercel site):      import { initWebAuth, signIn, ... } from './account/web'
 *   - Desktop (Electron):     import { initDesktopAuth, ... } from './account/desktop'
 *   - Mobile (React Native):  import { initMobileAuth, ... } from './account/mobile'
 */

// Configuration (single place to set GOOGLE_CLIENT_ID)
export {
  GOOGLE_CLIENT_ID,
  GOOGLE_SCOPES,
  DRIVE_API_BASE,
  CHATS_FILENAME,
  APP_DATA_SPACE,
  CACHE_PREFIX,
  cacheKeyFor,
} from './config.js';

// Core auth state & session lifecycle
export {
  setSession,
  signOut as signOutCore,
  switchAccount as switchAccountCore,
  isAuthenticated,
  getCurrentUser,
  getAccessToken,
  getIdToken,
  onAuthChange,
} from './auth-core.js';

// Drive appDataFolder persistence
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
} from './drive-storage.js';
