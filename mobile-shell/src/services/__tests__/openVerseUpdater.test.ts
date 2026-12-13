jest.mock('react-native-device-info', () => ({
  __esModule: true,
  default: { getVersion: jest.fn(() => '1.0.0') },
}));
// Loads a TurboModule via getEnforcing at import time, which throws under jest.
jest.mock('@dr.pogodin/react-native-fs', () => ({}));

import { isNewerVersion } from '@/services/openVerseUpdater';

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
    expect(isNewerVersion('3.0', '3.0.9')).toBe(false);
  });
  test('v prefix is stripped', () => {
    expect(isNewerVersion('v3.0.1', '3.0.0')).toBe(true);
  });
  test('missing/empty remote is not newer', () => {
    expect(isNewerVersion('', '3.0.0')).toBe(false);
    expect(isNewerVersion('', '')).toBe(false);
  });
});
