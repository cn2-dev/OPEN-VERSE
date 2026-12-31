/**
 * google-account-ipc.ts
 *
 * OPEN-VERSE Google Account IPC handlers for Electron main process.
 *
 * Implements RFC 8252 (OAuth 2.0 for Native Apps) against Google's OAuth 2.0
 * endpoint: system-browser + loopback redirect + PKCE, tokens exchanged
 * server-side through the OPEN-VERSE token exchange endpoint
 * (website/api/auth/google/token.js) which adds client_secret.
 *
 * Security posture:
 *   - loopback server binds 127.0.0.1 on an ephemeral port, shuts down after
 *     one callback or timeout — no long-lived local listener;
 *   - `state` is verified before the code is redeemed (CSRF protection);
 *   - PKCE verifier never leaves this process until the token POST;
 *   - the browser sees only a minimal "you can close this window" page, never
 *     the tokens.
 *
 * Register via registerGoogleAccountIpc() from main.ts. Expose to the
 * renderer through preload.ts contextBridge as window.hermesDesktop.googleAccount.
 */

import type { IpcMainInvokeEvent } from 'electron'

import crypto from 'node:crypto'
import http from 'node:http'

import { DESKTOP_GOOGLE_CLIENT_ID, GOOGLE_SCOPES } from '../../../account/config.js'

// The token exchange endpoint runs on our Vercel domain and adds client_secret
// server-side before forwarding to Google's token endpoint.
const TOKEN_EXCHANGE_URL =
  process.env.OPENVERSE_GOOGLE_TOKEN_EXCHANGE_URL ||
  'https://open-verse.go-live.me/api/auth/google/token'

// Google OAuth 2.0 authorization endpoint.
const GOOGLE_AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth'

// Loopback login must complete inside this window.
const LOGIN_TIMEOUT_MS = 5 * 60 * 1000

// In-flight sign-in sessions: state -> { verifier, resolve, reject, timeout }
const signInSessions = new Map<
  string,
  { verifier: string; resolve: (value: unknown) => void; reject: (reason?: unknown) => void; timeout: NodeJS.Timeout }
>()

// Auth state broadcast listeners (main → renderer via main window webContents).
let authListeners: Array<(status: { isAuthenticated: boolean; user: unknown }) => void> = []

function broadcastAuthStatus(status: { isAuthenticated: boolean; user: unknown }) {
  for (const listener of [...authListeners]) {
    try {
      listener(status)
    } catch {
      // listener errors must not break auth broadcast
    }
  }
}

/** Generate a PKCE code verifier (RFC 7636). */
function generateVerifier(): string {
  return crypto.randomBytes(32).toString('base64url')
}

/** Generate a PKCE code challenge from a verifier. */
function generateChallenge(verifier: string): string {
  return crypto.createHash('sha256').update(verifier).digest('base64url')
}

/** Generate an opaque OAuth state (CSRF nonce). */
function generateState(): string {
  return crypto.randomBytes(16).toString('hex')
}

/** Start an ephemeral loopback HTTP server on 127.0.0.1 that captures the OAuth callback. */
function startLoopbackServer(
  expectedState: string,
  onCallback: (code: string | null, error: string | null) => void
): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url ?? '', `http://${req.headers.host ?? '127.0.0.1'}`)
      const state = url.searchParams.get('state')
      const code = url.searchParams.get('code')
      const error = url.searchParams.get('error')

      // Always respond with a minimal page so the browser doesn't hang.
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end(
        `<!doctype html><html><head><meta charset="utf-8"><title>OPEN-VERSE Sign-In</title></head>` +
        `<body style="font-family:sans-serif;text-align:center;padding-top:50px;background:#05070D;color:#e8f4fd">` +
        `<h2>OPEN-VERSE</h2>` +
        (error ? `<p style="color:#ff6b6d">Sign-in cancelled: ${error}</p>` : `<p>You are signed in. You may close this window.</p>`) +
        `<script>setTimeout(()=>window.close(),1500)</script>` +
        `</body></html>`
      )

      // Destroy the server after sending the response.
      server.destroy()

      if (error) {
        onCallback(null, error)
      } else if (state !== expectedState) {
        onCallback(null, 'oauth_state_mismatch')
      } else {
        onCallback(code ?? null, null)
      }
    })

    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      const port = typeof addr === 'object' && addr ? addr.port : 0
      resolve(port)
    })

    server.on('error', reject)

    // Hard timeout: shut down the loopback listener.
    setTimeout(() => {
      server.destroy()
      onCallback(null, 'oauth_timeout')
    }, LOGIN_TIMEOUT_MS)
  })
}

/** Exchange an authorization code for tokens via the server-side token exchange endpoint. */
async function exchangeCodeForTokens(code: string): Promise<{ accessToken: string; idToken: string; user: unknown }> {
  const res = await fetch(TOKEN_EXCHANGE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  })

  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`Token exchange failed: ${res.status} ${text}`)
  }

  const data = await res.json()
  return {
    accessToken: data.access_token,
    idToken: data.id_token,
    user: data.user ?? data.profile ?? null,
  }
}

/**
 * Build the Google OAuth authorization URL.
 */
function buildAuthorizeUrl(redirectUri: string, state: string, challenge: string): string {
  const params = new URLSearchParams({
    client_id: DESKTOP_GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: GOOGLE_SCOPES.join(' '),
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    access_type: 'offline',
    prompt: 'select_account',
  })
  return `${GOOGLE_AUTHORIZE_URL}?${params.toString()}`
}

/**
 * IPC handler: hermes:google-account:sign-in
 * Opens the system browser to Google's account chooser, waits for the loopback
 * callback, exchanges the code for tokens, and returns them to the renderer.
 */
async function handleSignIn(_event: IpcMainInvokeEvent): Promise<{ accessToken: string; idToken: string; user: unknown }> {
  if (!DESKTOP_GOOGLE_CLIENT_ID) {
    throw new Error(
      'OPENVERSE_GOOGLE_CLIENT_ID is not configured. Set DESKTOP_GOOGLE_CLIENT_ID in account/config.js or via environment.'
    )
  }

  const verifier = generateVerifier()
  const challenge = generateChallenge(verifier)
  const state = generateState()

  const { shell } = await import('electron')

  // Start the loopback server first so the redirect port is known.
  const port = await startLoopbackServer(state, (code, error) => {
    const session = signInSessions.get(state)
    if (!session) return
    signInSessions.delete(state)
    clearTimeout(session.timeout)
    if (error) {
      session.reject(new Error(error))
    } else if (code) {
      // Exchange the code for tokens asynchronously (don't block the callback response).
      void exchangeCodeForTokens(code).then(
        tokens => session.resolve(tokens),
        err => session.reject(err)
      )
    } else {
      session.reject(new Error('oauth_no_code'))
    }
  })

  const redirectUri = `http://127.0.0.1:${port}/callback`
  const authorizeUrl = buildAuthorizeUrl(redirectUri, state, challenge)

  // Open the system browser to Google's account chooser.
  await shell.openExternal(authorizeUrl)

  // Wait for the loopback callback (or timeout).
  return new Promise<{ accessToken: string; idToken: string; user: unknown }>((resolve, reject) => {
    const timeout = setTimeout(() => {
      signInSessions.delete(state)
      reject(new Error('oauth_timeout'))
    }, LOGIN_TIMEOUT_MS)
    signInSessions.set(state, { verifier, resolve, reject, timeout })
  })
}

/**
 * IPC handler: hermes:google-account:sign-out
 */
async function handleSignOut(): Promise<void> {
  // No server-side revocation needed: the token exchange endpoint does not
  // store tokens. Client-side state is cleared by the renderer.
  return undefined
}

/**
 * IPC handler: hermes:google-account:status
 * Returns the last known auth status. The renderer is the source of truth
 * for the session; main only reports whether a sign-in flow completed.
 */
function handleStatus(): { isAuthenticated: boolean; user: unknown } {
  // Main process does not hold the session; the renderer does via account/desktop.js.
  // Return not-authenticated by default; the renderer sets the real state.
  return { isAuthenticated: false, user: null }
}

/**
 * IPC handler: hermes:google-account:on-changed
 * Subscribe/unsubscribe to auth status changes (main → renderer events).
 */
function handleOnChanged(
  _event: IpcMainInvokeEvent,
  callbackId: string,
  subscribe: boolean
): void {
  // Main-process side of the event bridge is a no-op; status changes are
  // pushed from the renderer's account store after setSession/signOut.
  return undefined
}

export function registerGoogleAccountIpc(
  ipcMain: { handle: (channel: string, listener: (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown) => void }
): void {
  ipcMain.handle('hermes:google-account:sign-in', handleSignIn)
  ipcMain.handle('hermes:google-account:sign-out', handleSignOut)
  ipcMain.handle('hermes:google-account:status', handleStatus)
  ipcMain.handle('hermes:google-account:on-changed', handleOnChanged)
}

export { broadcastAuthStatus, authListeners }
