import * as RNFS from '@dr.pogodin/react-native-fs';
import { Alert, Linking, NativeModules, Platform } from 'react-native';
import DeviceInfo from 'react-native-device-info';

const LATEST_JSON_URL = 'https://open-verse.go-live.me/latest.json';
const { DownloadModule } = NativeModules;

interface LatestManifest {
  version: string;
  platforms?: {
    android?: { url: string; sha256?: string; version?: string };
    ios?: { url: string; sha256?: string; version?: string };
  };
}

export function isNewerVersion(remote: string, local: string): boolean {
  const r = String(remote || '').replace(/^v/, '').split('.').map(Number);
  const l = String(local || '').replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < Math.max(r.length, l.length); i++) {
    const rv = r[i] || 0;
    const lv = l[i] || 0;
    if (rv > lv) return true;
    if (rv < lv) return false;
  }
  return false;
}

async function openApkUrlInBrowser(apkUrl: string): Promise<void> {
  try {
    await Linking.openURL(apkUrl);
  } catch {
    // Nothing else we can do here; the next startup check will offer the update again.
  }
}

/**
 * Downloads the APK next to the app's own files, then asks the native DownloadModule to hand it
 * to the system installer through a FileProvider content URI (the only way to grant the installer
 * read access - Linking.openURL cannot set FLAG_GRANT_READ_URI_PERMISSION). Falls back to opening
 * the URL in the browser whenever the native path is unavailable so the update still reaches the
 * user.
 */
async function installAndroidApkInPlace(apkUrl: string): Promise<void> {
  try {
    const toFile = `${RNFS.ExternalDirectoryPath}/open-verse-update.apk`;
    const res = await RNFS.downloadFile({ fromUrl: apkUrl, toFile }).promise;
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw new Error(`Update download failed with status ${res.statusCode}`);
    }

    if (DownloadModule?.installApk) {
      await DownloadModule.installApk(toFile);
      return;
    }
  } catch {
    // Download or in-place install failed - fall through to the browser below.
  }
  await openApkUrlInBrowser(apkUrl);
}

export interface OpenVerseUpdateInfo {
  version: string;
  url: string;
  platform: 'android' | 'ios';
}

/**
 * One manifest fetch, no alert: returns the update this platform should move
 * to, or null when this build is current (or offline). The manifest's
 * top-level version is the DESKTOP release; a platform whose build a release
 * did not rebuild keeps its own version in its entry, and comparing against
 * the desktop's would offer this app an "update" that is the build it
 * already runs — every launch, forever. So the platform entry wins.
 */
export async function probeOpenVerseUpdate(): Promise<OpenVerseUpdateInfo | null> {
  try {
    const res = await fetch(LATEST_JSON_URL, { cache: 'no-store' });
    if (!res.ok) return null;
    const manifest: LatestManifest = await res.json();
    const platformKey = Platform.OS === 'ios' ? 'ios' : 'android';
    const target = manifest.platforms?.[platformKey];
    const targetUrl = target?.url;
    if (!targetUrl) return null;

    const version = target?.version || manifest.version;
    if (!version || !isNewerVersion(version, DeviceInfo.getVersion())) {
      return null;
    }

    return { version, url: targetUrl, platform: platformKey };
  } catch {
    // Fail silently on offline startup
    return null;
  }
}

/** Download + hand to the OS installer (Android in-place APK; iOS opens the IPA download). */
export async function installOpenVerseUpdate(url: string): Promise<void> {
  if (Platform.OS === 'android') {
    await installAndroidApkInPlace(url);
  } else {
    await Linking.openURL(url);
  }
}

/** The launch-time prompt: one alert, its Update button installs in place. */
export function promptOpenVerseUpdate(info: OpenVerseUpdateInfo): void {
  Alert.alert(
    'OPEN-VERSE Update Available',
    `Version ${info.version} is available. Install now to upgrade in-place without losing your local data.`,
    [
      { text: 'Later', style: 'cancel' },
      {
        text: 'Update',
        onPress: () => {
          void installOpenVerseUpdate(info.url);
        },
      },
    ]
  );
}

export async function checkForOpenVerseUpdate(): Promise<void> {
  const info = await probeOpenVerseUpdate();
  if (info) promptOpenVerseUpdate(info);
}
