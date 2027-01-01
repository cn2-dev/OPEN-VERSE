/**
 * Vercel serverless function: exchanges an OAuth authorization code for tokens.
 *
 * The client secret lives HERE (server-side), never inside the desktop binary.
 * The client sends { code, client_id, code_verifier, grant_type, redirect_uri }
 * and this function adds `client_secret` before forwarding to Google's token
 * endpoint.
 *
 * Credentials are resolved per request:
 *   1. the deployment's own OAuth client: GOOGLE_CLIENT_SECRET paired with
 *      GOOGLE_CLIENT_ID (or OPENVERSE_GOOGLE_CLIENT_ID), defaulting to the
 *      OPEN-VERSE client compiled into current desktop and mobile builds;
 *   2. otherwise the public Desktop OAuth client config served by the Hermes
 *      Portal (`desktop-config`), kept so installs from before the OPEN-VERSE
 *      client switch can still sign in.
 *
 * The endpoint only accepts loopback redirect URIs and the authorization-code
 * grant, and it only forwards credentials for a client id it actually knows.
 */

const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token'
const DESKTOP_CONFIG_URL =
  'https://portal.nousresearch.com/api/oauth/gemini-auth/desktop-config'
const REMOTE_CONFIG_TTL_MS = 5 * 60 * 1000
const REMOTE_CONFIG_TIMEOUT_MS = 5000

// Public Desktop OAuth clients this endpoint can serve. The first is the
// OPEN-VERSE OAuth client (Google's consent screen shows OPEN-VERSE) compiled
// into current desktop and mobile builds; the second is the legacy Hermes
// Agent-branded client id from earlier builds.
const DEFAULT_CLIENT_ID =
  '646897782650-qq4g9ennbcj6849tcpuaqo5pmrh8oouj.apps.googleusercontent.com'
const LEGACY_CLIENT_ID =
  '362107531596-6im69aj88ts1deig50d8gqr3b5k3664j.apps.googleusercontent.com'

let remoteConfigCache = null

/** Trim whitespace/quotes accidentally pasted around an env var value. */
function cleanEnvValue(raw) {
  if (typeof raw !== 'string') return ''
  return raw
    .replace(/^\uFEFF/, '')
    .trim()
    .replace(/^['"](.*)['"]$/, '$1')
    .trim()
}

function envClientId() {
  return (
    cleanEnvValue(process.env.GOOGLE_CLIENT_ID) ||
    cleanEnvValue(process.env.OPENVERSE_GOOGLE_CLIENT_ID) ||
    DEFAULT_CLIENT_ID
  )
}

async function fetchRemoteDesktopConfig() {
  const now = Date.now()
  if (remoteConfigCache && remoteConfigCache.expiresAt > now) {
    return remoteConfigCache.value
  }

  try {
    const response = await fetch(DESKTOP_CONFIG_URL, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(REMOTE_CONFIG_TIMEOUT_MS)
    })
    if (!response.ok) return null

    const data = await response.json()
    const clientId = cleanEnvValue(data && data.client_id)
    const clientSecret = cleanEnvValue(data && data.client_secret)
    if (!clientId || !clientSecret) return null

    const value = { clientId, clientSecret }
    remoteConfigCache = { value, expiresAt: now + REMOTE_CONFIG_TTL_MS }
    return value
  } catch {
    return null
  }
}

function isLoopbackRedirect(uri) {
  try {
    const parsed = new URL(uri)
    if (parsed.protocol !== 'http:') return false
    return (
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === 'localhost' ||
      parsed.hostname === '[::1]'
    )
  } catch {
    return false
  }
}

async function credentialCandidates(clientId) {
  const candidates = []
  const envSecret = cleanEnvValue(process.env.GOOGLE_CLIENT_SECRET)

  if (envSecret && clientId === envClientId() && !candidates.includes(envSecret)) {
    candidates.push(envSecret)
  }

  const remote = await fetchRemoteDesktopConfig()
  if (
    remote &&
    remote.clientId === clientId &&
    !candidates.includes(remote.clientSecret)
  ) {
    candidates.push(remote.clientSecret)
  }

  return candidates
}

async function exchange(clientId, clientSecret, params) {
  const body = new URLSearchParams({
    code: params.code,
    client_id: clientId,
    code_verifier: params.code_verifier,
    grant_type: 'authorization_code',
    redirect_uri: params.redirect_uri,
    client_secret: clientSecret
  })

  const googleRes = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString()
  })

  let data = {}
  try {
    data = await googleRes.json()
  } catch {
    data = {}
  }

  return { ok: googleRes.ok, status: googleRes.status, data }
}

function isCredentialRejection(result) {
  const error = String(result.data.error || '')
  const detail = String(result.data.error_description || '').toLowerCase()
  return (
    error === 'invalid_client' ||
    error === 'unauthorized_client' ||
    detail.includes('client secret') ||
    detail.includes('client_id')
  )
}

module.exports = async function handler(req, res) {
  // Only allow POST
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'method_not_allowed' })
  }

  let payload = req.body || {}
  if (typeof payload === 'string') {
    try {
      payload = JSON.parse(payload)
    } catch {
      payload = {}
    }
  }

  const { code, client_id, code_verifier, grant_type, redirect_uri } = payload

  if (
    typeof code !== 'string' ||
    typeof client_id !== 'string' ||
    typeof code_verifier !== 'string' ||
    typeof redirect_uri !== 'string' ||
    !code ||
    !client_id ||
    !code_verifier ||
    !redirect_uri
  ) {
    return res.status(400).json({ error: 'missing_required_parameters' })
  }

  if (grant_type && grant_type !== 'authorization_code') {
    return res.status(400).json({ error: 'unsupported_grant_type' })
  }

  if (!isLoopbackRedirect(redirect_uri)) {
    return res.status(400).json({ error: 'invalid_redirect_uri' })
  }

  let candidates
  try {
    candidates = await credentialCandidates(client_id)
  } catch {
    candidates = []
  }

  if (candidates.length === 0) {
    const knownClient =
      client_id === DEFAULT_CLIENT_ID ||
      client_id === LEGACY_CLIENT_ID ||
      client_id === envClientId()

    return knownClient
      ? res.status(502).json({ error: 'server_not_configured' })
      : res.status(400).json({ error: 'invalid_client_id' })
  }

  try {
    let lastResult = null

    for (const clientSecret of candidates) {
      const result = await exchange(client_id, clientSecret, {
        code,
        code_verifier,
        redirect_uri
      })
      lastResult = result

      if (result.ok) {
        return res.status(200).json({
          access_token: result.data.access_token,
          id_token: result.data.id_token,
          expires_in: result.data.expires_in,
          token_type: result.data.token_type
        })
      }

      if (!isCredentialRejection(result)) {
        break
      }
    }

    const detail =
      (lastResult &&
        lastResult.data &&
        (lastResult.data.error_description || lastResult.data.error)) ||
      'unknown_error'

    return res
      .status((lastResult && lastResult.status) || 502)
      .json({ error: 'google_token_exchange_failed', detail })
  } catch (error) {
    return res.status(500).json({
      error: 'token_exchange_error',
      detail: error instanceof Error ? error.message : String(error)
    })
  }
}
