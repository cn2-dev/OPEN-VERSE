/**
 * google-account.ts
 *
 * The Google identity this install is signed in as, and where that identity
 * comes from.
 *
 * OPEN-VERSE is a local-first desktop agent, but an install is a PERSON, not a
 * machine: the first launch must establish WHO is using it before the TASKS
 * workspace opens. That identity is a real Google account chosen in the user's
 * own browser — never a hardcoded name or address — and it is stored on this
 * machine only, in `<hermes home>/account.json`.
 *
 * Two rules keep this honest:
 *   - the OAuth Desktop Client ID is a PUBLIC identifier (Google publishes it
 *     in every authorize request), so a default is compiled into the build
 *     and sign-in works on a fresh install with zero operator setup; it is
 *     still the LAST rung of the configuration ladder — the environment, the
 *     install's `.env` and `openverse.json` all win over the built-in value,
 *     and when none of them resolve the UI says exactly which key to set;
 *   - the stored account carries only the PROFILE Google returned (sub, name,
 *     email, picture) — no access token, no refresh token. The sign-in gate
 *     asks "who is this?", not "what may they do?"; the agent's own
 *     credentials live in their own stores.
 *
 * Pure helpers only (no `import 'electron'`), so the whole contract unit-tests
 * without a browser or a socket.
 */

import fs from 'node:fs'
import path from 'node:path'

/** Google's OAuth 2.0 authorization endpoint (the account chooser lives here). */
export const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth'
/** Google's token endpoint. The code is redeemed here with the PKCE verifier. */
export const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token'
/** The OIDC userinfo endpoint: the authoritative profile for an access token. */
export const GOOGLE_USERINFO_ENDPOINT = 'https://openidconnect.googleapis.com/v1/userinfo'

/** The loopback redirect path. Google's "Desktop app" client type accepts this. */
export const GOOGLE_CALLBACK_PATH = '/oauth/callback'

/** The scopes OPEN-VERSE asks for: an id, a name, a picture. Nothing else. */
export const GOOGLE_SCOPE = 'openid email profile'

/**
 * The environment key for the token exchange endpoint URL.
 *
 * When set, the OAuth authorization code is POSTED HERE instead of directly
 * to Google's token endpoint. This endpoint (a lightweight serverless
 * function, e.g. on Vercel) adds `client_secret` server-side before
 * forwarding to Google — so the secret never ships inside the desktop binary.
 *
 *   OPENVERSE_GOOGLE_TOKEN_EXCHANGE_URL=https://open-verse.go-live.me/api/auth/google/token
 *
 * Google's token endpoint requires the installed-app client secret even with
 * PKCE, so the exchange MUST go through this endpoint (or an install must
 * configure its own `OPENVERSE_GOOGLE_CLIENT_SECRET`). Set this key to
 * `direct` to bypass the proxy on an install that configured its own secret.
 */
export const GOOGLE_TOKEN_EXCHANGE_URL_ENV = 'OPENVERSE_GOOGLE_TOKEN_EXCHANGE_URL'
/** The bare Google-prefixed alias, accepted so an existing export works. */
export const GOOGLE_TOKEN_EXCHANGE_URL_ALIAS_ENV = 'GOOGLE_TOKEN_EXCHANGE_URL'

/**
 * The token-exchange endpoint COMPILED INTO THIS BUILD — the last rung of the
 * ladder in `resolveGoogleTokenExchangeUrl`.
 *
 * A fresh install with zero operator setup uses the OPEN-VERSE serverless
 * exchange (same-origin with the website) which appends the installed-app
 * client secret server-side. Pure PKCE alone is rejected by Google's token
 * endpoint with `client_secret is missing`, so this default is what makes
 * Google sign-in work out of the box on every OS.
 */
export const BAKED_GOOGLE_TOKEN_EXCHANGE_URL = 'https://open-verse.go-live.me/api/auth/google/token'

/**
 * The environment key the OAuth Desktop Client ID is read from. This is the
 * ONE line an operator has to set:
 *
 *   OPENVERSE_GOOGLE_CLIENT_ID=xxxxxxxx.apps.googleusercontent.com
 */
export const GOOGLE_CLIENT_ID_ENV = 'OPENVERSE_GOOGLE_CLIENT_ID'
/** The bare Google name, accepted as an alias so an existing export works. */
export const GOOGLE_CLIENT_ID_ALIAS_ENV = 'GOOGLE_CLIENT_ID'

/**
 * The OAuth Desktop Client ID COMPILED INTO THIS BUILD — the last rung of
 * the ladder in `resolveGoogleClientId`.
 *
 * Google PUBLISHES a Desktop Client ID in every authorize request, so it is a
 * PUBLIC identifier, never a secret (nothing here may ever be a client
 * secret). Baking it in is what lets a brand-new install sign in with zero
 * operator setup; the local-mode escape hatch still exists for installs that
 * cannot reach Google at all.
 *
 * It is the LAST rung: the environment, `<hermes home>/.env` and
 * `openverse.json` all win over it, so any install — or repackaged build —
 * can override it without a code change. Empty only in a build cut before a
 * client id existed; then the ladder still ends at null and the UI shows the
 * "set this key" instruction.
 *
 * This is the Desktop OAuth client whose credential pair is published by the
 * Hermes Portal `desktop-config` endpoint and consumed by
 * `website/api/auth/google/token.js`; the serverless exchange adds the
 * matching secret server-side. Deployments with their own Google Cloud OAuth
 * client set `OPENVERSE_GOOGLE_CLIENT_ID` here and `GOOGLE_CLIENT_ID` +
 * `GOOGLE_CLIENT_SECRET` on the proxy instead.
 */
export const BAKED_GOOGLE_CLIENT_ID = '362107531596-6im69aj88ts1deig50d8gqr3b5k3664j.apps.googleusercontent.com'

/**
 * The environment key the OAuth Desktop Client SECRET is read from:
 *
 *   OPENVERSE_GOOGLE_CLIENT_SECRET=xxxxxxxx
 *
 * The secret is OPTIONAL on the install: the default token exchange goes
 * through OPEN-VERSE's serverless endpoint (`BAKED_GOOGLE_TOKEN_EXCHANGE_URL`)
 * which adds the secret server-side. Google's token endpoint requires the
 * installed-app client secret even with PKCE, so an install that sets
 * `OPENVERSE_GOOGLE_TOKEN_EXCHANGE_URL=direct` (or points it at its own proxy)
 * can supply the secret here instead. Never treat a secret in a shipped binary
 * as confidential.
 */
export const GOOGLE_CLIENT_SECRET_ENV = 'OPENVERSE_GOOGLE_CLIENT_SECRET'
/** The bare Google name, accepted as an alias so an existing export works. */
export const GOOGLE_CLIENT_SECRET_ALIAS_ENV = 'GOOGLE_CLIENT_SECRET'

/** The install-owned app config file (JSON) that may carry the client id. */
export const GOOGLE_CONFIG_FILE = 'openverse.json'

/** The profile Google returns for the signed-in person. */
export interface GoogleAccount {
  /** Google's stable account id. */
  sub: string
  email: string
  name: string
  /** The avatar URL Google serves for this account. */
  picture: string
}

/** What this install persists about the signed-in person. */
export interface StoredGoogleAccount extends GoogleAccount {
  provider: 'google'
  /** When the sign-in completed (epoch ms). */
  signedInAt: number
}

/** base64url without `=` padding (RFC 7636 §4). */
function b64url(raw: Buffer): string {
  return raw.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Decode a base64url segment into a UTF-8 string. */
function decodeBase64Url(segment: string): string {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/')

  return Buffer.from(padded, 'base64').toString('utf8')
}

/**
 * The authorize URL the system browser opens.
 *
 * `prompt=select_account` is the whole point: it forces Google's OWN account
 * chooser, so every Google account already signed into that browser is offered
 * — including "Use another account" — instead of silently reusing whichever
 * session the browser happened to have.
 *
 * `code_challenge_method=S256` makes this a public client: no client secret
 * ever reaches this machine, so a stolen authorization code is useless on its
 * own.
 */
export function buildGoogleAuthorizeUrl(params: {
  clientId: string
  redirectUri: string
  challenge: string
  state: string
}): string {
  const query = new URLSearchParams({
    access_type: 'offline',
    client_id: params.clientId,
    code_challenge: params.challenge,
    code_challenge_method: 'S256',
    include_granted_scopes: 'true',
    prompt: 'select_account',
    redirect_uri: params.redirectUri,
    response_type: 'code',
    scope: GOOGLE_SCOPE,
    state: params.state
  })

  return `${GOOGLE_AUTH_ENDPOINT}?${query.toString()}`
}

/**
 * The claims OPEN-VERSE reads out of a Google ID token.
 *
 * The token is validated for the things a client can check without Google's
 * JWKS: the issuer, the audience (OUR client id — a token minted for another
 * app is refused) and the expiry. The PROFILE itself is taken from Google's
 * userinfo endpoint whenever an access token came back, because that response
 * arrives over TLS straight from Google.
 */
export function decodeGoogleIdToken(
  idToken: string,
  options: { clientId?: string; nowSeconds?: number } = {}
): GoogleAccount | null {
  const parts = String(idToken || '').split('.')

  if (parts.length < 2) {
    return null
  }

  let claims: any

  try {
    claims = JSON.parse(decodeBase64Url(parts[1]))
  } catch {
    return null
  }

  if (!claims || typeof claims !== 'object') {
    return null
  }

  const issuer = String(claims.iss || '')

  if (issuer !== 'https://accounts.google.com' && issuer !== 'accounts.google.com') {
    return null
  }

  if (options.clientId && String(claims.aud || '') !== options.clientId) {
    return null
  }

  const nowSeconds = options.nowSeconds ?? Math.floor(Date.now() / 1000)

  if (Number.isFinite(Number(claims.exp)) && Number(claims.exp) <= nowSeconds) {
    return null
  }

  const sub = String(claims.sub || '')
  const email = String(claims.email || '')

  if (!sub || !email) {
    return null
  }

  return {
    sub,
    email,
    name: String(claims.name || email),
    picture: String(claims.picture || '')
  }
}

/**
 * Fold Google's userinfo response into the account. The userinfo endpoint is
 * the authority for the profile (it is fetched over TLS with the access token
 * the token endpoint just minted); the ID token claims are the fallback.
 */
export function mergeGoogleUserInfo(account: GoogleAccount, info: any): GoogleAccount {
  if (!info || typeof info !== 'object') {
    return account
  }

  const sub = String(info.sub || account.sub)
  const email = String(info.email || account.email)
  const name = String(info.name || account.name || email)
  const picture = String(info.picture || account.picture || '')

  return { sub, email, name, picture }
}

/** The account file: `<hermes home>/account.json`. */
export function googleAccountPath(hermesHome: string): string {
  return path.join(hermesHome, 'account.json')
}

/**
 * Validate a parsed account file. Anything that is not a complete Google
 * profile is treated as "not signed in" — a half-written file must never leave
 * the app in a state where the gate is open but the workspace has no identity.
 */
export function parseStoredGoogleAccount(raw: unknown): StoredGoogleAccount | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null
  }

  const source = raw as Record<string, unknown>
  const sub = String(source.sub || '')
  const email = String(source.email || '')

  if (!sub || !email) {
    return null
  }

  const signedInAt = Number(source.signedInAt)

  return {
    provider: 'google',
    sub,
    email,
    name: String(source.name || email),
    picture: String(source.picture || ''),
    signedInAt: Number.isFinite(signedInAt) ? signedInAt : 0
  }
}

/** Read the stored account, or null when this install has never signed in. */
export function readStoredGoogleAccount(hermesHome: string): StoredGoogleAccount | null {
  try {
    const text = fs.readFileSync(googleAccountPath(hermesHome), 'utf8')

    return parseStoredGoogleAccount(JSON.parse(text))
  } catch {
    return null
  }
}

/**
 * Persist the account. Written atomically (a torn file would read as "not
 * signed in" and lock the user out of their own install) and owner-only where
 * the platform supports it.
 */
export function writeStoredGoogleAccount(hermesHome: string, account: GoogleAccount): StoredGoogleAccount {
  const stored: StoredGoogleAccount = {
    provider: 'google',
    sub: account.sub,
    email: account.email,
    name: account.name,
    picture: account.picture,
    signedInAt: Date.now()
  }

  const file = googleAccountPath(hermesHome)
  const temp = `${file}.tmp`

  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(temp, `${JSON.stringify(stored, null, 2)}\n`, { mode: 0o600 })
  fs.renameSync(temp, file)

  try {
    fs.chmodSync(file, 0o600)
  } catch {
    // Windows (and some network filesystems) have no POSIX mode; the file is
    // still inside the user's own home.
  }

  return stored
}

/** Forget the account: the next launch shows the welcome + sign-in gate again. */
export function clearStoredGoogleAccount(hermesHome: string): void {
  try {
    fs.rmSync(googleAccountPath(hermesHome), { force: true })
  } catch {
    // Already gone.
  }
}

/** The local-mode marker: `<hermes home>/local-mode.json`. */
export function localModePath(hermesHome: string): string {
  return path.join(hermesHome, 'local-mode.json')
}

/**
 * Schema version of the local-mode marker.
 *
 * v1.0.7 makes Welcome -> Google sign-in mandatory on every desktop launch.
 * Markers written before that gate existed (unversioned `{"localMode": true}`)
 * are stale state from an older build and must NOT open the gate silently.
 */
const LOCAL_MODE_SCHEMA_VERSION = 2

/**
 * Whether this install chose to run WITHOUT a Google account.
 *
 * The choice is the "$0 local-first" promise's escape hatch: an offline or
 * unconfigured install must never be locked out of its own workspace by a
 * sign-in it cannot complete. It is machine state, so main owns it and the
 * renderer only sees it through the status broadcast. Anything that is not
 * an explicit `{"localMode": true}` reads as false — a torn file must hold
 * the gate, never open it silently.
 */
export function readLocalMode(hermesHome: string): boolean {
  try {
    const raw: unknown = JSON.parse(fs.readFileSync(localModePath(hermesHome), 'utf8'))

    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return false
    }

    const record = raw as Record<string, unknown>

    return record.localMode === true && record.version === LOCAL_MODE_SCHEMA_VERSION
  } catch {
    return false
  }
}

/**
 * Record the choice to run without a Google account. Written atomically and
 * owner-only, exactly like the account file it stands beside.
 */
export function writeLocalMode(hermesHome: string): void {
  const file = localModePath(hermesHome)
  const temp = `${file}.tmp`

  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(
    temp,
    `${JSON.stringify({ localMode: true, version: LOCAL_MODE_SCHEMA_VERSION, chosenAt: Date.now() }, null, 2)}\n`,
    { mode: 0o600 }
  )
  fs.renameSync(temp, file)

  try {
    fs.chmodSync(file, 0o600)
  } catch {
    // Windows (and some network filesystems) have no POSIX mode; the file is
    // still inside the user's own home.
  }
}

/**
 * Forget the local-mode choice, so the gate holds again until an account
 * exists. Storing a real identity clears it: sign-in supersedes the flag,
 * which is what lets a later sign-out return the install to the gate instead
 * of leaving it half-identified.
 */
export function clearLocalMode(hermesHome: string): void {
  try {
    fs.rmSync(localModePath(hermesHome), { force: true })
  } catch {
    // Already gone.
  }
}

/** Read one key out of a dotenv file's text. */
export function parseDotenvValue(contents: string, key: string): string | null {
  const wanted = key.toUpperCase()

  for (const line of String(contents || '').replace(/^﻿/, '').split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/)

    if (!match || match[1].toUpperCase() !== wanted) {
      continue
    }

    const value = match[2].trim().replace(/^(['"])(.*)\1$/, '$2').trim()

    if (value) {
      return value
    }
  }

  return null
}

export interface GoogleClientIdSources {
  /** The process environment (the installer's `.env` is loaded into it). */
  env?: NodeJS.ProcessEnv
  /** The OPEN-VERSE home, where `.env` and `openverse.json` live. */
  hermesHome: string
  /** Injectable file reader (tests). */
  readFile?: (file: string) => string
}

function readTextFile(file: string): string {
  try {
    return fs.readFileSync(file, 'utf8')
  } catch {
    return ''
  }
}

/**
 * One ladder for both OAuth credentials: the environment wins, then the
 * install's `.env`, then the install's app config. The order is DATA, not a
 * ladder of `if`s, so the client id and the client secret can never disagree
 * about where configuration comes from.
 */
function resolveGoogleCredential(
  deps: GoogleClientIdSources,
  envKeys: string[],
  configKeys: string[]
): string | null {
  const env = deps.env ?? process.env

  for (const key of envKeys) {
    const value = env?.[key]

    if (typeof value === 'string' && value.trim()) {
      return value.trim()
    }
  }

  const readFile = deps.readFile ?? readTextFile
  const dotenv = readFile(path.join(deps.hermesHome, '.env'))

  for (const key of envKeys) {
    const value = parseDotenvValue(dotenv, key)

    if (value) {
      return value
    }
  }

  const configText = readFile(path.join(deps.hermesHome, GOOGLE_CONFIG_FILE))

  if (configText) {
    try {
      const config = JSON.parse(configText)

      for (const key of configKeys) {
        const value = config?.[key]

        if (typeof value === 'string' && value.trim()) {
          return value.trim()
        }
      }
    } catch {
      // A malformed app config is simply "no credential configured".
    }
  }

  return null
}

/**
 * The OAuth Desktop Client ID, from the first source that has one:
 *
 *   1. `OPENVERSE_GOOGLE_CLIENT_ID` in the environment
 *   2. `GOOGLE_CLIENT_ID` in the environment (alias)
 *   3. `OPENVERSE_GOOGLE_CLIENT_ID` (or `GOOGLE_CLIENT_ID`) in `<hermes home>/.env`
 *   4. `googleClientId` in `<hermes home>/openverse.json`
 *   5. `BAKED_GOOGLE_CLIENT_ID`, the public id compiled into this build
 *
 * Returns null only when not even the baked default exists — the caller
 * turns that into the "set this key" instruction the UI shows.
 */
export function resolveGoogleClientId(deps: GoogleClientIdSources): string | null {
  const configured = resolveGoogleCredential(
    deps,
    [GOOGLE_CLIENT_ID_ENV, GOOGLE_CLIENT_ID_ALIAS_ENV],
    ['googleClientId', 'google_client_id']
  )

  return configured ?? (BAKED_GOOGLE_CLIENT_ID.trim() || null)
}

/**
 * The OAuth Desktop Client SECRET, from the same ladder as the client id:
 *
 *   1. `OPENVERSE_GOOGLE_CLIENT_SECRET` in the environment
 *   2. `GOOGLE_CLIENT_SECRET` in the environment (alias)
 *   3. the same keys in `<hermes home>/.env`
 *   4. `googleClientSecret` in `<hermes home>/openverse.json`
 *
 * Returns null when none is configured — the token exchange then goes through
 * the serverless proxy that holds the secret (see
 * `resolveGoogleTokenExchangeUrl`).
 */
export function resolveGoogleClientSecret(deps: GoogleClientIdSources): string | null {
  return resolveGoogleCredential(
    deps,
    [GOOGLE_CLIENT_SECRET_ENV, GOOGLE_CLIENT_SECRET_ALIAS_ENV],
    ['googleClientSecret', 'google_client_secret']
  )
}

/**
 * The token-exchange endpoint, from the same ladder as the OAuth credentials:
 *
 *   1. `OPENVERSE_GOOGLE_TOKEN_EXCHANGE_URL` in the environment
 *   2. `GOOGLE_TOKEN_EXCHANGE_URL` in the environment (alias)
 *   3. the same keys in `<hermes home>/.env`
 *   4. `googleTokenExchangeUrl` in `<hermes home>/openverse.json`
 *   5. `BAKED_GOOGLE_TOKEN_EXCHANGE_URL`, compiled into this build
 *
 * The literal value `direct` (or `none`) disables the proxy and posts straight
 * to Google's token endpoint — for installs that configured their own client
 * secret. Returns null only in that explicit case.
 */
export function resolveGoogleTokenExchangeUrl(deps: GoogleClientIdSources): string | null {
  const configured = resolveGoogleCredential(
    deps,
    [GOOGLE_TOKEN_EXCHANGE_URL_ENV, GOOGLE_TOKEN_EXCHANGE_URL_ALIAS_ENV],
    ['googleTokenExchangeUrl', 'google_token_exchange_url']
  )

  if (configured) {
    const normalized = configured.trim().toLowerCase()

    if (normalized === 'direct' || normalized === 'none' || normalized === 'off') {
      return null
    }

    return configured.trim()
  }

  return BAKED_GOOGLE_TOKEN_EXCHANGE_URL.trim() || null
}

/**
 * The operator-facing instructions for a missing client id. One key, one
 * line, one place — the same text the UI shows and the release notes quote.
 */
export function googleClientIdInstruction(): string {
  return `${GOOGLE_CLIENT_ID_ENV}=<your OAuth Desktop Client ID>.apps.googleusercontent.com`
}

/** The operator-facing instructions for a missing client secret. */
export function googleClientSecretInstruction(): string {
  return `${GOOGLE_CLIENT_SECRET_ENV}=<your OAuth Desktop Client Secret>`
}
