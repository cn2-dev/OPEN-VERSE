/**
 * OPEN-VERSE Account Module — Drive appDataFolder Storage
 * Platform-agnostic Google Drive API v3 persistence using fetch().
 *
 * Stores chats.json in each user's private, hidden Drive appDataFolder
 * (spaces: "appDataFolder"). No shared database, no public device folders.
 * Local cache scoped strictly by Google user sub ID: chats_cache_<sub_id>.
 */

import {
  DRIVE_API_BASE,
  CHATS_FILENAME,
  APP_DATA_SPACE,
  cacheKeyFor,
} from './config.js';

import {
  getAccessToken,
  getCurrentUser,
  isAuthenticated,
} from './auth-core.js';

// In-memory scoped cache: Map<cacheKey, { chats, fileId, lastSynced }>
const scopedCache = new Map();

function getCacheKey(subId) {
  return cacheKeyFor(subId);
}

function getScopedCache() {
  const user = getCurrentUser();
  if (!user) return null;
  return scopedCache.get(getCacheKey(user.sub)) || null;
}

function setScopedCache(data) {
  const user = getCurrentUser();
  if (!user) return;
  scopedCache.set(getCacheKey(user.sub), {
    ...data,
    lastSynced: Date.now(),
  });
}

/**
 * Clear scoped cache for a given user sub ID (used on logout / account switch).
 */
export function clearScopedCache(subId) {
  scopedCache.delete(getCacheKey(subId));
}

/**
 * Clear all scoped caches (used on logout).
 */
export function clearAllScopedCaches() {
  scopedCache.clear();
}

/**
 * Make an authenticated Drive API request.
 */
async function driveRequest(method, path, body = null, params = {}) {
  if (!isAuthenticated()) {
    throw new Error('Not authenticated');
  }

  const url = new URL(`${DRIVE_API_BASE}${path}`);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      url.searchParams.set(key, String(value));
    }
  });

  const headers = {
    Authorization: `Bearer ${getAccessToken()}`,
    'Content-Type': body ? 'application/json' : undefined,
  };
  Object.entries(headers).forEach(([key, value]) => {
    if (value === undefined) delete headers[key];
  });

  const res = await fetch(url.toString(), {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Drive API ${method} ${path} failed: ${res.status} ${text}`);
  }

  if (res.status === 204) return null;
  return res.json();
}

/**
 * Find the chats.json file in the user's appDataFolder.
 */
async function findChatsFile() {
  const files = await driveRequest('GET', '/files', null, {
    spaces: APP_DATA_SPACE,
    fields: 'files(id, name, modifiedTime)',
    q: `name = '${CHATS_FILENAME}' and trashed = false`,
  });
  return (files && files.files && files.files[0]) || null;
}

/**
 * Initialize Drive storage: ensure chats.json exists in appDataFolder.
 * Returns { fileId, chats }.
 */
export async function initDriveStorage() {
  const cached = getScopedCache();
  if (cached) return cached;

  let file = await findChatsFile();
  let chats = [];

  if (!file) {
    const created = await driveRequest('POST', '/files', {
      name: CHATS_FILENAME,
      mimeType: 'application/json',
      parents: [APP_DATA_SPACE],
    });
    file = { id: created.id, name: CHATS_FILENAME };
  } else {
    const content = await driveRequest('GET', `/files/${file.id}?alt=media`);
    try {
      chats = content && content.chats ? content.chats : [];
    } catch (err) {
      chats = [];
    }
  }

  setScopedCache({ chats, fileId: file.id });
  return { chats, fileId: file.id };
}

/**
 * Read all chats from Drive.
 */
export async function readChats() {
  const state = await initDriveStorage();
  return state.chats;
}

/**
 * Write all chats to Drive (full replace).
 */
export async function writeChats(chats) {
  const state = await initDriveStorage();
  const body = { chats };
  if (state.fileId) {
    await driveRequest('PATCH', `/files/${state.fileId}`, body);
  } else {
    const created = await driveRequest('POST', '/files', {
      name: CHATS_FILENAME,
      mimeType: 'application/json',
      parents: [APP_DATA_SPACE],
    });
    state.fileId = created.id;
  }
  setScopedCache({ chats, fileId: state.fileId });
  return state.fileId;
}

/**
 * Append a single chat record.
 */
export async function appendChat(chat) {
  const chats = await readChats();
  chats.push({ ...chat, id: chat.id || crypto.randomUUID?.() ?? String(Date.now()), createdAt: chat.createdAt || new Date().toISOString() });
  await writeChats(chats);
  return chat;
}

/**
 * Update a chat by id.
 */
export async function updateChat(id, patch) {
  const chats = await readChats();
  const idx = chats.findIndex((c) => c.id === id);
  if (idx === -1) throw new Error(`Chat not found: ${id}`);
  chats[idx] = { ...chats[idx], ...patch };
  await writeChats(chats);
  return chats[idx];
}

/**
 * Delete a chat by id.
 */
export async function deleteChat(id) {
  const chats = await readChats();
  const filtered = chats.filter((c) => c.id !== id);
  if (filtered.length === chats.length) throw new Error(`Chat not found: ${id}`);
  await writeChats(filtered);
}

/**
 * List chat summaries (id, title, updatedAt).
 */
export async function listChats() {
  const chats = await readChats();
  return chats
    .map((c) => ({ id: c.id, title: c.title || 'Untitled', updatedAt: c.updatedAt || c.createdAt }))
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}
