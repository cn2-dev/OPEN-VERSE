/**
 * OPEN-VERSE v2.0.6 — shared Account Sync / Device Registry types, ported
 * from `hermes-agent/apps/desktop/electron/account-sync.ts` and
 * `hermes-agent/apps/desktop/src/global.d.ts`.
 */

export type DevicePlatform = 'windows' | 'macos' | 'linux' | 'android' | 'ios';
export type DeviceStatus = 'online' | 'offline';

export interface AccountSyncDevice {
  device_id: string;
  user_id: string;
  device_name: string;
  platform: DevicePlatform;
  app_version: string;
  capabilities: Record<string, unknown>;
  status: DeviceStatus;
  last_seen_at: number;
  created_at: number;
  control_enabled: boolean;
  revoked?: boolean;
  current?: boolean;
}

export interface AccountSyncSnapshot {
  deviceId: string;
  userId: string | null;
  signedIn: boolean;
  online: boolean;
  backend: string;
  lastSyncedAt: number | null;
  devices: AccountSyncDevice[];
  conversationCount: number;
  pendingCount: number;
  error: string | null;
}

/** Capabilities advertised per platform (desktop `capabilitiesFor`). Mobile
 *  cannot run terminal/shell/desktop-window-control; iOS is sandboxed. */
export function capabilitiesFor(platform: DevicePlatform): Record<string, unknown> {
  return {
    platform,
    terminal: platform !== 'android' && platform !== 'ios',
    filesystem: true,
    window_control:
      platform === 'windows' || platform === 'macos' || platform === 'linux',
    sandboxed: platform === 'ios',
  };
}

/** OPEN-VERSE release manifest base — the MOVING `releases/latest/download`
 *  directory, never a versioned one. electron-updater polls
 *  `<base>/<channel>-<platform>.yml` (e.g. `stable-win.yml`) for update
 *  checks; feed files carry absolute asset URLs. */
export const OPENVERSE_RELEASE_BASE_URL =
  'https://github.com/cn2-dev/open-verse-releases/releases/latest/download';

/** Latest release metadata — one level deeper than the feed base. */
export const OPENVERSE_LATEST_JSON_URL =
  'https://github.com/cn2-dev/open-verse-releases/releases/latest/download/latest.json';

/** Stable channel name. */
export const OPENVERSE_STABLE_CHANNEL = 'stable';
