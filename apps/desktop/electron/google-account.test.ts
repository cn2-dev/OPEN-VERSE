import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it, test } from 'vitest'

import {
  BAKED_GOOGLE_CLIENT_ID,
  BAKED_GOOGLE_TOKEN_EXCHANGE_URL,
  buildGoogleAuthorizeUrl,
  clearLocalMode,
  clearStoredGoogleAccount,
  decodeGoogleIdToken,
  GOOGLE_AUTH_ENDPOINT,
  GOOGLE_CALLBACK_PATH,
  GOOGLE_CLIENT_ID_ENV,
  GOOGLE_CLIENT_SECRET_ENV,
  GOOGLE_SCOPE,
  GOOGLE_TOKEN_EXCHANGE_URL_ENV,
  googleAccountPath,
  googleClientIdInstruction,
  googleClientSecretInstruction,
  localModePath,
  mergeGoogleUserInfo,
  parseDotenvValue,
  parseStoredGoogleAccount,
  readLocalMode,
  readStoredGoogleAccount,
  resolveGoogleClientId,
  resolveGoogleClientSecret,
  resolveGoogleTokenExchangeUrl,
  writeLocalMode,
  writeStoredGoogleAccount
} from './google-account'

let home: string

beforeEach(() => {
  home = fs.mkdtempSync(path.join(os.tmpdir(), 'openverse-google-account-'))
})

afterEach(() => {
  fs.rmSync(home, { recursive: true, force: true })
})

describe('the authorize URL', () => {
  it('is the Google account chooser with PKCE S256 and the loopback redirect', () => {
    const url = buildGoogleAuthorizeUrl({
      clientId: 'abc.apps.googleusercontent.com',
      redirectUri: 'http://127.0.0.1:51234/oauth/callback',
      challenge: 'challenge-value',
      state: 'state-value'
    })

    assert.ok(url.startsWith(`${GOOGLE_AUTH_ENDPOINT}?`))

    const parsed = new URL(url)

    assert.equal(parsed.searchParams.get('client_id'), 'abc.apps.googleusercontent.com')
    assert.equal(parsed.searchParams.get('code_challenge'), 'challenge-value')
    assert.equal(parsed.searchParams.get('code_challenge_method'), 'S256')
    assert.equal(parsed.searchParams.get('state'), 'state-value')
    assert.equal(parsed.searchParams.get('response_type'), 'code')
    assert.equal(parsed.searchParams.get('redirect_uri'), 'http://127.0.0.1:51234/oauth/callback')
  })

  it('forces the account chooser and asks only for an identity', () => {
    const parsed = new URL(
      buildGoogleAuthorizeUrl({
        clientId: 'abc.apps.googleusercontent.com',
        redirectUri: 'http://127.0.0.1:51234/oauth/callback',
        challenge: 'c',
        state: 's'
      })
    )

    // Without select_account Google silently reuses whichever session the
    // browser happens to have — the exact thing this gate must not do.
    assert.equal(parsed.searchParams.get('prompt'), 'select_account')
    assert.equal(parsed.searchParams.get('scope'), GOOGLE_SCOPE)
    assert.equal(GOOGLE_SCOPE, 'openid email profile')
  })

  it('never carries a secret to the browser', () => {
    const parsed = new URL(
      buildGoogleAuthorizeUrl({
        clientId: 'abc.apps.googleusercontent.com',
        redirectUri: 'http://127.0.0.1:51234/oauth/callback',
        challenge: 'c',
        state: 's'
      })
    )

    assert.equal(parsed.searchParams.get('client_secret'), null)
  })
})

describe('the ID token', () => {
  const clientId = 'abc.apps.googleusercontent.com'

  function idToken(claims: Record<string, unknown>): string {
    const payload = Buffer.from(JSON.stringify(claims)).toString('base64url')

    return `header.${payload}.signature`
  }

  it('accepts a well-formed token for OUR client', () => {
    const claims = decodeGoogleIdToken(
      idToken({
        iss: 'https://accounts.google.com',
        aud: clientId,
        exp: Math.floor(Date.now() / 1000) + 3600,
        sub: '12345',
        email: 'person@example.com',
        name: 'A Person',
        picture: 'https://example.com/a.png'
      }),
      { clientId }
    )

    assert.deepEqual(claims, {
      sub: '12345',
      email: 'person@example.com',
      name: 'A Person',
      picture: 'https://example.com/a.png'
    })
  })

  it('refuses a token minted for another app', () => {
    assert.equal(
      decodeGoogleIdToken(
        idToken({
          iss: 'https://accounts.google.com',
          aud: 'someone-else.apps.googleusercontent.com',
          exp: Math.floor(Date.now() / 1000) + 3600,
          sub: '1',
          email: 'person@example.com'
        }),
        { clientId }
      ),
      null
    )
  })

  it('refuses an expired token', () => {
    assert.equal(
      decodeGoogleIdToken(
        idToken({
          iss: 'https://accounts.google.com',
          aud: clientId,
          exp: 1_000,
          sub: '1',
          email: 'person@example.com'
        }),
        { clientId }
      ),
      null
    )
  })

  it('refuses a token from another issuer', () => {
    assert.equal(
      decodeGoogleIdToken(
        idToken({
          iss: 'https://evil.example.com',
          aud: clientId,
          exp: Math.floor(Date.now() / 1000) + 3600,
          sub: '1',
          email: 'person@example.com'
        }),
        { clientId }
      ),
      null
    )
  })

  it('refuses a malformed token', () => {
    assert.equal(decodeGoogleIdToken('not-a-token', { clientId }), null)
    assert.equal(decodeGoogleIdToken('a.!!!.c', { clientId }), null)
  })
})

describe('the profile merge', () => {
  it('prefers Google userinfo over the ID token claims', () => {
    const merged = mergeGoogleUserInfo(
      { sub: '1', email: 'old@example.com', name: 'Old Name', picture: 'old.png' },
      { sub: '1', email: 'new@example.com', name: 'New Name', picture: 'new.png' }
    )

    assert.equal(merged.email, 'new@example.com')
    assert.equal(merged.name, 'New Name')
    assert.equal(merged.picture, 'new.png')
  })

  it('falls back to the claims when userinfo is empty', () => {
    const claims = { sub: '1', email: 'person@example.com', name: 'A Person', picture: 'p.png' }

    assert.deepEqual(mergeGoogleUserInfo(claims, null), claims)
  })
})

describe('the dotenv reader', () => {
  it('reads a key, ignoring comments and blank lines', () => {
    const contents = ['# a comment', '', 'OPENVERSE_GOOGLE_CLIENT_ID=abc', 'OTHER=1'].join('\n')

    assert.equal(parseDotenvValue(contents, 'OPENVERSE_GOOGLE_CLIENT_ID'), 'abc')
  })

  it('strips quotes and surrounding whitespace', () => {
    assert.equal(parseDotenvValue('KEY="  value  "', 'KEY'), 'value')
    assert.equal(parseDotenvValue("KEY='value'", 'KEY'), 'value')
    assert.equal(parseDotenvValue('  KEY  =  value  ', 'KEY'), 'value')
  })

  it('accepts an export prefix and a BOM', () => {
    assert.equal(parseDotenvValue('﻿export KEY=value', 'KEY'), 'value')
  })

  it('matches the key case-insensitively', () => {
    assert.equal(parseDotenvValue('key=value', 'KEY'), 'value')
  })

  it('returns null for an absent or empty key', () => {
    assert.equal(parseDotenvValue('OTHER=1', 'KEY'), null)
    assert.equal(parseDotenvValue('KEY=', 'KEY'), null)
    assert.equal(parseDotenvValue('', 'KEY'), null)
  })
})

describe('the client id ladder', () => {
  it('prefers the environment over every file', () => {
    fs.writeFileSync(path.join(home, '.env'), `${GOOGLE_CLIENT_ID_ENV}=from-dotenv\n`)
    fs.writeFileSync(path.join(home, 'openverse.json'), JSON.stringify({ googleClientId: 'from-config' }))

    assert.equal(
      resolveGoogleClientId({
        env: { [GOOGLE_CLIENT_ID_ENV]: 'from-env' },
        hermesHome: home
      }),
      'from-env'
    )
  })

  it('accepts the bare GOOGLE_CLIENT_ID alias', () => {
    assert.equal(resolveGoogleClientId({ env: { GOOGLE_CLIENT_ID: 'alias' }, hermesHome: home }), 'alias')
  })

  it('falls back to the install .env', () => {
    fs.writeFileSync(path.join(home, '.env'), `${GOOGLE_CLIENT_ID_ENV}=from-dotenv\n`)

    assert.equal(resolveGoogleClientId({ env: {}, hermesHome: home }), 'from-dotenv')
  })

  it('falls back to the install app config', () => {
    fs.writeFileSync(path.join(home, 'openverse.json'), JSON.stringify({ googleClientId: 'from-config' }))

    assert.equal(resolveGoogleClientId({ env: {}, hermesHome: home }), 'from-config')
  })

  it('falls back to the client id baked into the build', () => {
    // The last rung is the compiled-in public id. It reads as "not
    // configured" only in a build cut without one.
    assert.equal(resolveGoogleClientId({ env: {}, hermesHome: home }), BAKED_GOOGLE_CLIENT_ID || null)
  })

  it('treats a malformed app config as "no config of its own"', () => {
    fs.writeFileSync(path.join(home, 'openverse.json'), '{ not json')

    assert.equal(resolveGoogleClientId({ env: {}, hermesHome: home }), BAKED_GOOGLE_CLIENT_ID || null)
  })

  it('names the exact key when the client id is missing', () => {
    assert.ok(googleClientIdInstruction().includes(GOOGLE_CLIENT_ID_ENV))
  })
})

describe('the client secret ladder', () => {
  it('walks the same ladder as the client id', () => {
    fs.writeFileSync(path.join(home, '.env'), `${GOOGLE_CLIENT_SECRET_ENV}=from-dotenv\n`)

    assert.equal(resolveGoogleClientSecret({ env: {}, hermesHome: home }), 'from-dotenv')
    assert.equal(
      resolveGoogleClientSecret({ env: { [GOOGLE_CLIENT_SECRET_ENV]: 'from-env' }, hermesHome: home }),
      'from-env'
    )
    assert.equal(
      resolveGoogleClientSecret({ env: { GOOGLE_CLIENT_SECRET: 'alias' }, hermesHome: home }),
      'alias'
    )
  })

  it('is null when nothing is configured — the PKCE-only public client', () => {
    assert.equal(resolveGoogleClientSecret({ env: {}, hermesHome: home }), null)
  })

  it('reads the secret out of the install app config', () => {
    fs.writeFileSync(path.join(home, 'openverse.json'), JSON.stringify({ googleClientSecret: 'from-config' }))

    assert.equal(resolveGoogleClientSecret({ env: {}, hermesHome: home }), 'from-config')
  })

  it('names the exact key when the secret is missing', () => {
    assert.ok(googleClientSecretInstruction().includes(GOOGLE_CLIENT_SECRET_ENV))
  })
})

describe('the token exchange endpoint ladder', () => {
  it('prefers the environment over every file', () => {
    fs.writeFileSync(path.join(home, '.env'), `${GOOGLE_TOKEN_EXCHANGE_URL_ENV}=https://dotenv.example/token\n`)
    fs.writeFileSync(
      path.join(home, 'openverse.json'),
      JSON.stringify({ googleTokenExchangeUrl: 'https://config.example/token' })
    )

    assert.equal(
      resolveGoogleTokenExchangeUrl({
        env: { [GOOGLE_TOKEN_EXCHANGE_URL_ENV]: 'https://env.example/token' },
        hermesHome: home
      }),
      'https://env.example/token'
    )
  })

  it('accepts the bare GOOGLE_TOKEN_EXCHANGE_URL alias', () => {
    assert.equal(
      resolveGoogleTokenExchangeUrl({
        env: { GOOGLE_TOKEN_EXCHANGE_URL: 'https://alias.example/token' },
        hermesHome: home
      }),
      'https://alias.example/token'
    )
  })

  it('falls back to the install .env and app config', () => {
    fs.writeFileSync(path.join(home, '.env'), `${GOOGLE_TOKEN_EXCHANGE_URL_ENV}=https://dotenv.example/token\n`)

    assert.equal(resolveGoogleTokenExchangeUrl({ env: {}, hermesHome: home }), 'https://dotenv.example/token')

    fs.rmSync(path.join(home, '.env'))
    fs.writeFileSync(
      path.join(home, 'openverse.json'),
      JSON.stringify({ googleTokenExchangeUrl: 'https://config.example/token' })
    )

    assert.equal(resolveGoogleTokenExchangeUrl({ env: {}, hermesHome: home }), 'https://config.example/token')
  })

  it('falls back to the exchange endpoint baked into the build', () => {
    assert.equal(resolveGoogleTokenExchangeUrl({ env: {}, hermesHome: home }), BAKED_GOOGLE_TOKEN_EXCHANGE_URL)
    assert.ok(BAKED_GOOGLE_TOKEN_EXCHANGE_URL.startsWith('https://'))
  })

  it('treats explicit direct/none as "no proxy" for installs with their own secret', () => {
    for (const value of ['direct', 'none', 'off', ' DIRECT ']) {
      assert.equal(
        resolveGoogleTokenExchangeUrl({ env: { [GOOGLE_TOKEN_EXCHANGE_URL_ENV]: value }, hermesHome: home }),
        null
      )
    }
  })
})

describe('the stored account', () => {
  const account = { sub: '12345', email: 'person@example.com', name: 'A Person', picture: 'p.png' }

  it('round-trips through the account file', () => {
    writeStoredGoogleAccount(home, account)

    const stored = readStoredGoogleAccount(home)

    assert.equal(stored?.provider, 'google')
    assert.equal(stored?.sub, '12345')
    assert.equal(stored?.email, 'person@example.com')
    assert.equal(stored?.name, 'A Person')
    assert.equal(stored?.picture, 'p.png')
    assert.ok((stored?.signedInAt ?? 0) > 0)
  })

  it('never stores a token', () => {
    writeStoredGoogleAccount(home, account)

    const raw = fs.readFileSync(googleAccountPath(home), 'utf8')

    assert.equal(raw.includes('access_token'), false)
    assert.equal(raw.includes('refresh_token'), false)
    assert.equal(raw.includes('id_token'), false)
  })

  it('is forgotten by the sign-out', () => {
    writeStoredGoogleAccount(home, account)
    clearStoredGoogleAccount(home)

    assert.equal(readStoredGoogleAccount(home), null)
  })

  it('treats a half-written file as "not signed in"', () => {
    fs.writeFileSync(googleAccountPath(home), JSON.stringify({ email: 'person@example.com' }))

    assert.equal(readStoredGoogleAccount(home), null)
    assert.equal(parseStoredGoogleAccount({ sub: '1' }), null)
    assert.equal(parseStoredGoogleAccount(null), null)
    assert.equal(parseStoredGoogleAccount([]), null)
  })

  it('is null when the file does not exist', () => {
    assert.equal(readStoredGoogleAccount(path.join(home, 'nowhere')), null)
  })
})

describe('the local-mode choice', () => {
  it('is off until the person chooses it', () => {
    assert.equal(readLocalMode(home), false)
  })

  it('round-trips through the marker file', () => {
    writeLocalMode(home)

    assert.equal(readLocalMode(home), true)
    assert.equal(fs.existsSync(localModePath(home)), true)
  })

  it('treats a torn or foreign file as "not chosen"', () => {
    // A torn write must HOLD the gate, never open it silently.
    fs.writeFileSync(localModePath(home), '{"localMode": true')
    assert.equal(readLocalMode(home), false)

    fs.writeFileSync(localModePath(home), JSON.stringify({ somethingElse: true }))
    assert.equal(readLocalMode(home), false)

    fs.writeFileSync(localModePath(home), JSON.stringify([true]))
    assert.equal(readLocalMode(home), false)

    fs.writeFileSync(localModePath(home), JSON.stringify({ localMode: 1 }))
    assert.equal(readLocalMode(home), false)
  })

  it('ignores legacy unversioned markers so the v1.0.7 gate still holds', () => {
    // Exact shape left behind by older builds on Windows/Linux/macOS.
    fs.writeFileSync(localModePath(home), JSON.stringify({ localMode: true, chosenAt: 1798160485263 }))
    assert.equal(readLocalMode(home), false)

    fs.writeFileSync(localModePath(home), JSON.stringify({ localMode: true, version: 1 }))
    assert.equal(readLocalMode(home), false)
  })

  it('is forgotten when a real identity lands', () => {
    writeLocalMode(home)
    clearLocalMode(home)

    assert.equal(readLocalMode(home), false)
    assert.equal(fs.existsSync(localModePath(home)), false)
  })

  it('is forgotten even when the marker was never written', () => {
    clearLocalMode(home)

    assert.equal(readLocalMode(home), false)
  })
})
