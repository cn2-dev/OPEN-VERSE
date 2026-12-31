import { NativeModules } from 'react-native';
import * as Keychain from 'react-native-keychain';
import { Buffer } from 'buffer';
import uiStore from '@/store/UIStore';

/**
 * OPEN-VERSE Mobile Google Sign-In (OAuth 2.0 Authorization Code + PKCE).
 *
 * Uses the OS browser via LoopbackAuthModule (Android Custom Tab / iOS
 * ASWebAuthenticationSession) against Google's OAuth 2.0 endpoint
 * (`https://accounts.google.com/o/oauth2/v2/auth`) and exchanges the code
 * through OPEN-VERSE's token exchange endpoint
 * (`https://open-verse.go-live.me/api/auth/google/token`) so no client secret
 * ships inside the mobile binary.
 */

const { LoopbackAuthModule } = NativeModules;

export const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
export const GOOGLE_TOKEN_EXCHANGE_URL = 'https://open-verse.go-live.me/api/auth/google/token';
export const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
export const GOOGLE_USERINFO_ENDPOINT = 'https://openidconnect.googleapis.com/v1/userinfo';
export const GOOGLE_REVOKE_ENDPOINT = 'https://oauth2.googleapis.com/revoke';
export const GOOGLE_MANAGE_ACCOUNT_URL = 'https://myaccount.google.com';

export const GOOGLE_CLIENT_ID = '362107531596-6im69aj88ts1deig50d8gqr3b5k3664j.apps.googleusercontent.com';
const GOOGLE_SCOPES = 'openid email profile';
const PORT_PLACEHOLDER = '__LOOPBACK_PORT__';
const CALLBACK_PATH = '/oauth/callback';
const SIGN_IN_TIMEOUT_MS = 10 * 60_000;
const KEYCHAIN_SERVICE = 'dev.cn2.openverse.google';

export interface GoogleAccount {
  sub: string;
  email: string;
  name: string;
  picture: string;
}

interface StoredGoogleCredentials extends GoogleAccount {
  provider: 'google';
  id_token: string;
  access_token: string;
  expires_at: number;
  signedInAt: number;
}

export type GoogleAuthErrorCode =
  | 'unavailable'
  | 'cancelled'
  | 'timeout'
  | 'no_browser'
  | 'denied'
  | 'invalid_response'
  | 'signed_out'
  | 'network';

export class GoogleAuthError extends Error {
  code: GoogleAuthErrorCode;
  constructor(code: GoogleAuthErrorCode, message: string) {
    super(message);
    this.name = 'GoogleAuthError';
    this.code = code;
  }
}

function base64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/[=]+$/, '');
}

function randomToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return base64Url(bytes);
}

function parseQuery(url: string): Record<string, string> {
  const query = url.split('?')[1]?.split('#')[0] ?? '';
  const params: Record<string, string> = {};
  for (const pair of query.split('&')) {
    if (!pair) continue;
    const [key, value = ''] = pair.split('=');
    params[decodeURIComponent(key)] = decodeURIComponent(value.replace(/\+/g, ' '));
  }
  return params;
}

function extractCallbackPort(callbackUrl: string): string {
  const match = callbackUrl.match(/^http:\/\/127\.0\.0\.1:(\d+)/i);
  if (!match?.[1]) {
    throw new GoogleAuthError('invalid_response', 'Missing loopback port in callback URL.');
  }
  return match[1];
}

export function decodeGoogleIdToken(idToken: string, clientId: string = GOOGLE_CLIENT_ID): GoogleAccount | null {
  try {
    const parts = String(idToken || '').split('.');
    if (parts.length < 2) return null;
    const padded = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
    if (!claims || typeof claims !== 'object') return null;
    const iss = String(claims.iss || '');
    if (iss !== 'https://accounts.google.com' && iss !== 'accounts.google.com') return null;
    if (clientId && String(claims.aud || '') !== clientId) return null;
    const nowSeconds = Math.floor(Date.now() / 1000);
    if (Number.isFinite(Number(claims.exp)) && Number(claims.exp) <= nowSeconds) return null;
    const sub = String(claims.sub || '');
    const email = String(claims.email || '');
    if (!sub || !email) return null;
    return {
      sub,
      email,
      name: String(claims.name || email),
      picture: String(claims.picture || ''),
    };
  } catch {
    return null;
  }
}

async function fetchGoogleUserInfo(accessToken: string): Promise<Partial<GoogleAccount> | null> {
  try {
    const res = await fetch(GOOGLE_USERINFO_ENDPOINT, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    const info = await res.json();
    if (!info || typeof info !== 'object') return null;
    return {
      sub: info.sub ? String(info.sub) : undefined,
      email: info.email ? String(info.email) : undefined,
      name: info.name ? String(info.name) : undefined,
      picture: info.picture ? String(info.picture) : undefined,
    };
  } catch {
    return null;
  }
}

function mapNativeError(e: any): GoogleAuthError {
  const code = e?.code;
  if (code === 'cancelled' || code === 'timeout' || code === 'no_browser') {
    return new GoogleAuthError(code, e?.message ?? 'Sign in did not complete.');
  }
  return new GoogleAuthError('unavailable', e?.message ?? 'Google sign-in is unavailable on this build.');
}

async function readStored(): Promise<StoredGoogleCredentials | null> {
  try {
    const creds = await Keychain.getGenericPassword({ service: KEYCHAIN_SERVICE });
    if (!creds) return null;
    const parsed = JSON.parse(creds.password);
    if (!parsed || typeof parsed !== 'object' || !parsed.email || !parsed.sub) return null;
    return parsed as StoredGoogleCredentials;
  } catch {
    return null;
  }
}

async function writeStored(creds: StoredGoogleCredentials): Promise<void> {
  await Keychain.setGenericPassword('google', JSON.stringify(creds), { service: KEYCHAIN_SERVICE });
}

class GoogleAuth {
  async getAccount(): Promise<GoogleAccount | null> {
    const creds = await readStored();
    if (!creds) return null;
    return {
      sub: creds.sub,
      email: creds.email,
      name: creds.name || creds.email,
      picture: creds.picture || '',
    };
  }

  async signIn(): Promise<GoogleAccount> {
    if (!LoopbackAuthModule) {
      throw new GoogleAuthError('unavailable', 'Loopback auth native module is unavailable in this build.');
    }

    const verifier = randomToken();
    const state = randomToken();
    const challenge = await LoopbackAuthModule.sha256Base64Url(verifier);
    const redirectTemplate = `http://127.0.0.1:${PORT_PLACEHOLDER}${CALLBACK_PATH}`;

    const query = new URLSearchParams({
      access_type: 'offline',
      client_id: GOOGLE_CLIENT_ID,
      code_challenge: challenge,
      code_challenge_method: 'S256',
      include_granted_scopes: 'true',
      prompt: 'select_account',
      redirect_uri: redirectTemplate,
      response_type: 'code',
      scope: GOOGLE_SCOPES,
      state,
    });

    const authUrl = `${GOOGLE_AUTH_ENDPOINT}?${query.toString()}`;
    let callbackUrl: string;
    try {
      callbackUrl = await LoopbackAuthModule.authorize(authUrl, CALLBACK_PATH, SIGN_IN_TIMEOUT_MS);
    } catch (e: any) {
      throw mapNativeError(e);
    }

    const params = parseQuery(callbackUrl);
    if (params.error) {
      if (params.error === 'access_denied') {
        throw new GoogleAuthError('denied', 'Google sign-in was denied.');
      }
      throw new GoogleAuthError('invalid_response', params.error_description || params.error);
    }

    if (!params.code || params.state !== state) {
      throw new GoogleAuthError('invalid_response', 'Google returned an invalid authorization callback.');
    }

    const port = extractCallbackPort(callbackUrl);
    const redirectUri = `http://127.0.0.1:${port}${CALLBACK_PATH}`;

    let exchangeRes: Response;
    try {
      exchangeRes = await fetch(GOOGLE_TOKEN_EXCHANGE_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          code: params.code,
          client_id: GOOGLE_CLIENT_ID,
          code_verifier: verifier,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
        }),
      });
    } catch (e: any) {
      throw new GoogleAuthError('network', e?.message ?? 'Could not reach the authentication server.');
    }

    const tokenBody = await exchangeRes.json().catch(() => ({}));
    if (!exchangeRes.ok || !tokenBody?.access_token) {
      const detail = tokenBody?.detail || tokenBody?.error_description || tokenBody?.error || `HTTP ${exchangeRes.status}`;
      throw new GoogleAuthError('invalid_response', `Google token exchange failed: ${detail}`);
    }

    const fromIdToken = tokenBody.id_token ? decodeGoogleIdToken(tokenBody.id_token, GOOGLE_CLIENT_ID) : null;
    const fromUserInfo = await fetchGoogleUserInfo(tokenBody.access_token);

    const sub = fromUserInfo?.sub || fromIdToken?.sub || '';
    const email = fromUserInfo?.email || fromIdToken?.email || '';
    if (!sub || !email) {
      throw new GoogleAuthError('invalid_response', 'Google did not return an account email.');
    }

    const account: GoogleAccount = {
      sub,
      email,
      name: fromUserInfo?.name || fromIdToken?.name || email,
      picture: fromUserInfo?.picture || fromIdToken?.picture || '',
    };

    const expiresInSec = Number(tokenBody.expires_in) || 3600;
    await writeStored({
      ...account,
      provider: 'google',
      id_token: String(tokenBody.id_token || ''),
      access_token: String(tokenBody.access_token),
      expires_at: Date.now() + expiresInSec * 1000,
      signedInAt: Date.now(),
    });

    await uiStore.setToStorage('google_signin_notice_seen', true);
    return account;
  }

  async signOut(): Promise<void> {
    const creds = await readStored();
    if (creds?.access_token) {
      try {
        await fetch(`${GOOGLE_REVOKE_ENDPOINT}?token=${encodeURIComponent(creds.access_token)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        });
      } catch {
        // Best-effort revocation; clear local credentials regardless.
      }
    }
    await Keychain.resetGenericPassword({ service: KEYCHAIN_SERVICE }).catch(() => undefined);
    await uiStore.setToStorage('onboarding_google_signin_completed', false).catch(() => undefined);
  }
}

const googleAuth = new GoogleAuth();
export default googleAuth;
