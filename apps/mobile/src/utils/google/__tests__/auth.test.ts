const mockAuthorize = jest.fn();
const mockSha256Base64Url = jest.fn(async (input: string) => `challenge:${input.slice(0, 8)}`);
const mockCancel = jest.fn();
const mockGetGenericPassword = jest.fn();
const mockSetGenericPassword = jest.fn();
const mockResetGenericPassword = jest.fn();
const mockSetToStorage = jest.fn(async () => undefined);

jest.mock('react-native', () => ({
  NativeModules: {
    LoopbackAuthModule: {
      authorize: (...args: any[]) => mockAuthorize(...args),
      sha256Base64Url: (input: string) => mockSha256Base64Url(input),
      cancel: (...args: any[]) => mockCancel(...args),
    },
  },
}));

jest.mock('react-native-keychain', () => ({
  getGenericPassword: (...args: any[]) => mockGetGenericPassword(...args),
  setGenericPassword: (...args: any[]) => mockSetGenericPassword(...args),
  resetGenericPassword: (...args: any[]) => mockResetGenericPassword(...args),
}));

jest.mock('@/store/UIStore', () => ({
  __esModule: true,
  default: {
    setToStorage: (key: string, value: unknown) => mockSetToStorage(key, value),
  },
}));

import googleAuth, {
  GOOGLE_AUTH_ENDPOINT,
  GOOGLE_CLIENT_ID,
  GOOGLE_REVOKE_ENDPOINT,
  GOOGLE_TOKEN_EXCHANGE_URL,
  GOOGLE_USERINFO_ENDPOINT,
  GoogleAuthError,
} from '@/utils/google/auth';

function makeIdToken(payload: Record<string, unknown>): string {
  const encode = (obj: unknown) =>
    Buffer.from(JSON.stringify(obj), 'utf8')
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/[=]+$/, '');
  return `${encode({ alg: 'RS256' })}.${encode(payload)}.sig`;
}

describe('googleAuth mobile OAuth flow', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetGenericPassword.mockResolvedValue(false);
    mockSetGenericPassword.mockResolvedValue(true);
    mockResetGenericPassword.mockResolvedValue(true);
  });

  test('authorizes with accounts.google.com, exchanges code with open-verse token endpoint, and stores Google profile', async () => {
    let seenState = '';
    mockAuthorize.mockImplementation(async (authUrl: string, callbackPath: string) => {
      expect(authUrl.startsWith(GOOGLE_AUTH_ENDPOINT)).toBe(true);
      expect(authUrl).not.toContain('auth.openai.com');
      expect(callbackPath).toBe('/oauth/callback');
      const parsed = new URL(authUrl);
      expect(parsed.searchParams.get('client_id')).toBe(GOOGLE_CLIENT_ID);
      expect(parsed.searchParams.get('prompt')).toBe('select_account');
      expect(parsed.searchParams.get('scope')).toBe('openid email profile');
      seenState = parsed.searchParams.get('state') || '';
      return `http://127.0.0.1:43210/oauth/callback?code=auth-code-1&state=${encodeURIComponent(seenState)}`;
    });

    const idToken = makeIdToken({
      iss: 'https://accounts.google.com',
      aud: GOOGLE_CLIENT_ID,
      sub: 'sub-123',
      email: 'user@example.com',
      name: 'Test User',
      picture: 'https://lh3.googleusercontent.com/avatar.png',
      exp: Math.floor(Date.now() / 1000) + 3600,
    });

    const fetchMock = jest.fn(async (url: string) => {
      if (url === GOOGLE_TOKEN_EXCHANGE_URL) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ access_token: 'g-access-1', id_token: idToken, expires_in: 3600 }),
        } as any;
      }
      if (url === GOOGLE_USERINFO_ENDPOINT) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ sub: 'sub-123', email: 'user@example.com', name: 'Test User', picture: 'https://lh3.googleusercontent.com/avatar.png' }),
        } as any;
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    });
    (global as any).fetch = fetchMock;

    const account = await googleAuth.signIn();
    expect(account).toEqual({
      sub: 'sub-123',
      email: 'user@example.com',
      name: 'Test User',
      picture: 'https://lh3.googleusercontent.com/avatar.png',
    });

    expect(fetchMock).toHaveBeenCalledWith(
      GOOGLE_TOKEN_EXCHANGE_URL,
      expect.objectContaining({
        method: 'POST',
        body: expect.stringContaining('"redirect_uri":"http://127.0.0.1:43210/oauth/callback"'),
      }),
    );
    expect(mockSetGenericPassword).toHaveBeenCalledWith(
      'google',
      expect.stringContaining('"provider":"google"'),
      { service: 'dev.cn2.openverse.google' },
    );
  });

  test('throws denied when Google callback returns error=access_denied', async () => {
    mockAuthorize.mockResolvedValue('http://127.0.0.1:43210/oauth/callback?error=access_denied');
    await expect(googleAuth.signIn()).rejects.toMatchObject({ name: 'GoogleAuthError', code: 'denied' });
  });

  test('throws invalid_response when OAuth state mismatches', async () => {
    mockAuthorize.mockResolvedValue('http://127.0.0.1:43210/oauth/callback?code=abc&state=wrong-state');
    await expect(googleAuth.signIn()).rejects.toBeInstanceOf(GoogleAuthError);
  });

  test('signOut revokes token and clears Keychain under OPEN-VERSE Google service', async () => {
    mockGetGenericPassword.mockResolvedValue({
      username: 'google',
      password: JSON.stringify({ sub: 'sub-123', email: 'user@example.com', access_token: 'tok-99' }),
    });
    const fetchMock = jest.fn(async () => ({ ok: true, status: 200 }) as any);
    (global as any).fetch = fetchMock;

    await googleAuth.signOut();
    expect(fetchMock).toHaveBeenCalledWith(
      `${GOOGLE_REVOKE_ENDPOINT}?token=tok-99`,
      expect.objectContaining({ method: 'POST' }),
    );
    expect(mockResetGenericPassword).toHaveBeenCalledWith({ service: 'dev.cn2.openverse.google' });
  });
});
