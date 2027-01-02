jest.mock('react-native-device-info', () => ({
  __esModule: true,
  default: { getVersion: jest.fn(() => '2.0.3') },
}));
// Loads a TurboModule via getEnforcing at import time, which throws under jest.
jest.mock('@dr.pogodin/react-native-fs', () => ({}));

import { Alert } from 'react-native';

import { checkForOpenVerseUpdate, isNewerVersion, probeOpenVerseUpdate } from '@/services/openVerseUpdater';

describe('isNewerVersion', () => {
  test('higher major is newer', () => {
    expect(isNewerVersion('4.0.0', '3.9.9')).toBe(true);
  });
  test('higher minor is newer', () => {
    expect(isNewerVersion('3.1.0', '3.0.9')).toBe(true);
  });
  test('higher patch is newer', () => {
    expect(isNewerVersion('3.0.1', '3.0.0')).toBe(true);
  });
  test('same version is not newer', () => {
    expect(isNewerVersion('3.0.0', '3.0.0')).toBe(false);
  });
  test('lower version is not newer', () => {
    expect(isNewerVersion('2.9.9', '3.0.0')).toBe(false);
  });
  test('missing segments compare as zero', () => {
    expect(isNewerVersion('3.1', '3.0.9')).toBe(true);
  });
  test('v prefix is stripped', () => {
    expect(isNewerVersion('v3.0.1', '3.0.0')).toBe(true);
  });
  test('missing/empty remote is not newer', () => {
    expect(isNewerVersion('', '3.0.0')).toBe(false);
  });
  test('missing/empty remote is not newer', () => {
    expect(isNewerVersion('', '')).toBe(false);
  });
});

describe('checkForOpenVerseUpdate', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  /** Serve a manifest to the updater. Both platforms carry the same version, so the test does not depend on the host platform. */
  function serveManifest(manifest: unknown): void {
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => manifest,
    })) as unknown as typeof fetch;
  }

  test('a newer desktop release does not offer the app the build it already runs', async () => {
    serveManifest({
      version: '2.0.4',
      platforms: {
        android: { url: 'https://example.test/OPEN-VERSE-2.0.3.apk', version: '2.0.3' },
        ios: { url: 'https://example.test/OPEN-VERSE-2.0.3.ipa', version: '2.0.3' },
      },
    });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);

    await checkForOpenVerseUpdate();

    expect(alert).not.toHaveBeenCalled();
  });

  test('a newer build of the app is offered', async () => {
    serveManifest({
      version: '2.0.5',
      platforms: {
        android: { url: 'https://example.test/OPEN-VERSE-2.0.5.apk', version: '2.0.5' },
        ios: { url: 'https://example.test/OPEN-VERSE-2.0.5.ipa', version: '2.0.5' },
      },
    });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);

    await checkForOpenVerseUpdate();

    expect(alert).toHaveBeenCalledTimes(1);
  });

  test('probe returns the newer build without alerting (the drawer banner path)', async () => {
    serveManifest({
      version: '2.0.5',
      platforms: {
        android: { url: 'https://example.test/OPEN-VERSE-2.0.5.apk', version: '2.0.5' },
        ios: { url: 'https://example.test/OPEN-VERSE-2.0.5.ipa', version: '2.0.5' },
      },
    });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);

    const info = await probeOpenVerseUpdate();

    expect(alert).not.toHaveBeenCalled();
    expect(info?.version).toBe('2.0.5');
    expect(info?.url).toContain('2.0.5');
    expect(['android', 'ios']).toContain(info?.platform);
  });

  test('probe returns null when this build is already current', async () => {
    serveManifest({
      version: '2.0.3',
      platforms: {
        android: { url: 'https://example.test/OPEN-VERSE-2.0.3.apk', version: '2.0.3' },
        ios: { url: 'https://example.test/OPEN-VERSE-2.0.3.ipa', version: '2.0.3' },
      },
    });

    await expect(probeOpenVerseUpdate()).resolves.toBeNull();
  });

  test('a manifest without a platform version falls back to the release version', async () => {
    serveManifest({
      version: '2.0.4',
      platforms: {
        android: { url: 'https://example.test/OPEN-VERSE-2.0.4.apk' },
        ios: { url: 'https://example.test/OPEN-VERSE-2.0.4.ipa' },
      },
    });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);

    await checkForOpenVerseUpdate();

    expect(alert).toHaveBeenCalledTimes(1);
  });
});
