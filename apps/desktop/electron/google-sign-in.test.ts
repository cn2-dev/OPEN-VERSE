import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { GOOGLE_CLIENT_ID_ENV } from './google-account'
import { createGoogleSignIn, type GoogleSignInStatus } from './google-sign-in'

const CLIENT_ID = 'abc.apps.googleusercontent.com'
const DEFAULT_PROXY = 'https://open-verse.go-live.me/api/auth/google/token'

function idToken(claims: Record<string, unknown>): string {
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url')

  return `header.${payload}.signature`
}

const VALID_CLAIMS = {
  iss: 'https://accounts.google.com',
  aud: CLIENT_ID,
  exp: Math.floor(Date.now() / 1000) + 3600,
  sub: '12345',
  email: 'person@example.com',
  name: 'A Person',
  picture: 'https://example.com/a.png'
}

interface Harness {
  signIn: ReturnType<typeof createGoogleSignIn>
  stored: { sub: string; email: string; name: string; picture: string }[]
  openExternal: ReturnType<typeof vi.fn>
  postForm: ReturnType<typeof vi.fn>
  fetchUserInfo: ReturnType<typeof vi.fn>
  changed: () => number
}

/**
 * A harness around the real loopback flow: a real 127.0.0.1 listener, the
 * real PKCE pair, and a fake browser that answers the redirect exactly the
 * way Google's does.
 */
function createHarness(
  options: {
    clientId?: string | null
    clientSecret?: string | null
    tokenExchangeUrl?: string | null
    token?: Record<string, unknown>
    tokenError?: Error
    proxyError?: Error
    userInfo?: Record<string, unknown>
    userInfoError?: Error
    answer?: (authorizeUrl: string) => { url: string } | null
  } = {}
): Harness {
  const stored: Harness['stored'] = []
  let changes = 0

  const postForm = vi.fn(async (url: string, form: Record<string, string>) => {
    if (options.tokenError) {
      throw options.tokenError
    }

    if (options.proxyError && url === options.tokenExchangeUrl) {
      throw options.proxyError
    }

    void form

    return options.token ?? { access_token: 'at', id_token: idToken(VALID_CLAIMS) }
  })

  const fetchUserInfo = vi.fn(async (_accessToken: string) => {
    if (options.userInfoError) {
      throw options.userInfoError
    }

    return options.userInfo ?? VALID_CLAIMS
  })

  const openExternal = vi.fn(async (url: string) => {
    const answer = options.answer?.(url)

    if (!answer) {
      return
    }

    // The browser does not wait for the page to load before the user sees it.
    void fetch(answer.url).catch(() => undefined)
  })

  const signIn = createGoogleSignIn({
    openExternal,
    clientId: () => (options.clientId === undefined ? CLIENT_ID : options.clientId),
    clientSecret: () => (options.clientSecret === undefined ? null : options.clientSecret),
    tokenExchangeUrl: () => (options.tokenExchangeUrl === undefined ? DEFAULT_PROXY : options.tokenExchangeUrl),
    storeAccount: account => stored.push(account),
    clearAccount: () => stored.splice(0, stored.length),
    readAccount: () => stored[0] ?? null,
    postForm,
    fetchUserInfo,
    onChanged: () => {
      changes += 1
    }
  })

  return {
    signIn,
    stored,
    openExternal,
    postForm,
    fetchUserInfo,
    changed: () => changes
  }
}

/** The callback URL Google would redirect to, carrying the flow's own state. */
function callbackUrl(authorizeUrl: string, code: string, state?: string): string {
  const parsed = new URL(authorizeUrl)
  const redirectUri = parsed.searchParams.get('redirect_uri')!
  const stateValue = state ?? parsed.searchParams.get('state')!

  return `${redirectUri}?code=${encodeURIComponent(code)}&state=${encodeURIComponent(stateValue)}`
}

/** The flow's tail is a real socket round trip; give it room under load. */
const settle = { timeout: 5_000, interval: 25 }

let harness: Harness | null = null

beforeEach(() => {
  harness = null
})

afterEach(() => {
  harness?.signIn.cancel()
  harness = null
})

describe('the sign-in flow', () => {
  it('opens Google account chooser with PKCE S256 and the loopback redirect', async () => {
    harness = createHarness()

    const result = await harness.signIn.signIn()

    assert.equal(result.started, true)
    assert.equal(harness.openExternal.mock.calls.length, 1)

    const authorize = new URL(harness.openExternal.mock.calls[0][0] as string)

    assert.equal(authorize.origin + authorize.pathname, 'https://accounts.google.com/o/oauth2/v2/auth')
    assert.equal(authorize.searchParams.get('client_id'), CLIENT_ID)
    assert.equal(authorize.searchParams.get('code_challenge_method'), 'S256')
    assert.equal(authorize.searchParams.get('prompt'), 'select_account')
    assert.equal(authorize.searchParams.get('scope'), 'openid email profile')
    assert.equal(authorize.searchParams.get('response_type'), 'code')
    assert.ok(authorize.searchParams.get('code_challenge'))
    assert.ok(authorize.searchParams.get('state'))

    const redirect = new URL(authorize.searchParams.get('redirect_uri')!)

    assert.equal(redirect.hostname, '127.0.0.1')
    assert.equal(redirect.pathname, '/oauth/callback')
  })

  it('redeems the code with the PKCE verifier that matches the challenge', async () => {
    harness = createHarness({
      answer: url => ({ url: callbackUrl(url, 'the-code') })
    })

    await harness.signIn.signIn()
    await vi.waitFor(() => expect(harness!.stored).toHaveLength(1), settle)

    const form = harness.postForm.mock.calls[0][1] as Record<string, string>
    const authorize = new URL(harness.openExternal.mock.calls[0][0] as string)
    const expectedChallenge = createHash('sha256').update(form.code_verifier).digest('base64url')

    assert.equal(form.code, 'the-code')
    assert.equal(form.grant_type, 'authorization_code')
    assert.equal(form.client_id, CLIENT_ID)
    assert.equal(form.redirect_uri, authorize.searchParams.get('redirect_uri'))
    assert.equal(authorize.searchParams.get('code_challenge'), expectedChallenge)
  })

  it('sends the client secret alongside the verifier only when one is configured', async () => {
    harness = createHarness({
      clientSecret: 'the-secret',
      tokenExchangeUrl: null,
      answer: url => ({ url: callbackUrl(url, 'the-code') })
    })

    await harness.signIn.signIn()
    await vi.waitFor(() => expect(harness!.stored).toHaveLength(1), settle)

    const form = harness.postForm.mock.calls[0][1] as Record<string, string>

    assert.equal(form.client_secret, 'the-secret')
    assert.ok(form.code_verifier)
  })

  it('runs as a pure public client when no secret is configured', async () => {
    harness = createHarness({
      answer: url => ({ url: callbackUrl(url, 'the-code') })
    })

    await harness.signIn.signIn()
    await vi.waitFor(() => expect(harness!.stored).toHaveLength(1), settle)

    const form = harness.postForm.mock.calls[0][1] as Record<string, string>

    assert.equal('client_secret' in form, false)
    assert.equal(harness.postForm.mock.calls[0][0], DEFAULT_PROXY)
  })

  it('refuses a secretless direct exchange instead of posting to Google', async () => {
    harness = createHarness({ tokenExchangeUrl: null })

    const result = await harness.signIn.signIn()

    assert.equal(result.started, false)
    assert.match(result.error ?? '', /client secret/i)
    assert.equal(harness.openExternal.mock.calls.length, 0)
    assert.equal(harness.postForm.mock.calls.length, 0)
  })

  it('posts the exchange to the configured proxy URL without a client secret', async () => {
    const proxy = 'https://open-verse.go-live.me/api/auth/google/token'

    harness = createHarness({
      clientSecret: 'should-not-be-sent-to-proxy',
      tokenExchangeUrl: proxy,
      answer: url => ({ url: callbackUrl(url, 'the-code') })
    })

    await harness.signIn.signIn()
    await vi.waitFor(() => expect(harness!.stored).toHaveLength(1), settle)

    assert.equal(harness.postForm.mock.calls[0][0], proxy)
    const form = harness.postForm.mock.calls[0][1] as Record<string, string>

    assert.equal('client_secret' in form, false)
    assert.equal(form.code_verifier.length > 0, true)
    assert.equal(harness.postForm.mock.calls.length, 1)
  })

  it('falls back to Google direct with the local secret when the proxy fails', async () => {
    const proxy = 'https://open-verse.go-live.me/api/auth/google/token'

    harness = createHarness({
      clientSecret: 'the-local-secret',
      tokenExchangeUrl: proxy,
      proxyError: new Error('proxy unavailable'),
      answer: url => ({ url: callbackUrl(url, 'the-code') })
    })

    await harness.signIn.signIn()
    await vi.waitFor(() => expect(harness!.stored).toHaveLength(1), settle)

    assert.equal(harness.postForm.mock.calls.length, 2)
    assert.equal(harness.postForm.mock.calls[0][0], proxy)
    assert.equal(harness.postForm.mock.calls[1][0], 'https://oauth2.googleapis.com/token')
    const directForm = harness.postForm.mock.calls[1][1] as Record<string, string>

    assert.equal(directForm.client_secret, 'the-local-secret')
  })

  it('stores the profile Google returned', async () => {
    harness = createHarness({
      userInfo: { sub: '12345', email: 'person@example.com', name: 'A Person', picture: 'p.png' },
      answer: url => ({ url: callbackUrl(url, 'the-code') })
    })

    await harness.signIn.signIn()
    await vi.waitFor(() => expect(harness!.stored).toHaveLength(1), settle)

    assert.deepEqual(harness.stored[0], {
      sub: '12345',
      email: 'person@example.com',
      name: 'A Person',
      picture: 'p.png'
    })
    assert.equal(harness.signIn.status().signedIn, true)
  })

  it('ignores a callback carrying a foreign state and keeps waiting', async () => {
    harness = createHarness({
      answer: url => ({ url: callbackUrl(url, 'the-code', 'somebody-elses-state') })
    })

    await harness.signIn.signIn()

    // The stray redirect must not complete, abort or redeem anything.
    await new Promise(resolve => setTimeout(resolve, 50))

    assert.equal(harness.stored.length, 0)
    assert.equal(harness.postForm.mock.calls.length, 0)
    assert.equal(harness.signIn.status().pending, true)
  })

  it('a cancelled flow stores nothing and reports no error', async () => {
    harness = createHarness()

    await harness.signIn.signIn()
    assert.equal(harness.signIn.status().pending, true)

    assert.equal(harness.signIn.cancel(), true)

    await vi.waitFor(() => expect(harness!.signIn.status().pending).toBe(false), settle)

    assert.equal(harness.stored.length, 0)
    assert.equal(harness.signIn.status().lastError, null)
  })

  it('surfaces a failed token exchange as the last error', async () => {
    harness = createHarness({
      tokenError: new Error('Google token endpoint refused the request (400): invalid_grant'),
      answer: url => ({ url: callbackUrl(url, 'the-code') })
    })

    await harness.signIn.signIn()

    await vi.waitFor(() => expect(harness!.signIn.status().lastError).toContain('invalid_grant'), settle)

    assert.equal(harness.stored.length, 0)
    assert.equal(harness.signIn.status().signedIn, false)
  })

  it('falls back to the ID token claims when userinfo is unreachable', async () => {
    harness = createHarness({
      userInfoError: new Error('network down'),
      answer: url => ({ url: callbackUrl(url, 'the-code') })
    })

    await harness.signIn.signIn()
    await vi.waitFor(() => expect(harness!.stored).toHaveLength(1), settle)

    assert.equal(harness.stored[0].email, 'person@example.com')
  })

  it('reports the exact configuration line when the client id is missing', async () => {
    harness = createHarness({ clientId: null })

    const result = await harness.signIn.signIn()

    assert.equal(result.started, false)
    assert.ok(result.error?.includes(GOOGLE_CLIENT_ID_ENV))
    assert.equal(harness.openExternal.mock.calls.length, 0)
  })

  it('re-opens the browser at the SAME authorize URL (no new flow, no new state)', async () => {
    harness = createHarness()

    await harness.signIn.signIn()

    const first = harness.openExternal.mock.calls[0][0] as string

    assert.equal(await harness.signIn.reopen(), true)
    assert.equal(harness.openExternal.mock.calls.length, 2)
    assert.equal(harness.openExternal.mock.calls[1][0], first)
  })

  it('forgets the account on sign-out', async () => {
    harness = createHarness({
      answer: url => ({ url: callbackUrl(url, 'the-code') })
    })

    await harness.signIn.signIn()
    await vi.waitFor(() => expect(harness!.stored).toHaveLength(1), settle)

    const status: GoogleSignInStatus = harness.signIn.signOut()

    assert.equal(status.signedIn, false)
    assert.equal(status.account, null)
  })

  it('broadcasts the account truth on every change', async () => {
    harness = createHarness({
      answer: url => ({ url: callbackUrl(url, 'the-code') })
    })

    const before = harness.changed()

    await harness.signIn.signIn()
    await vi.waitFor(() => expect(harness!.stored).toHaveLength(1), settle)

    assert.ok(harness.changed() > before)
  })
})
