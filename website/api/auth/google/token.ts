/**
 * Vercel serverless function: exchanges an OAuth authorization code for tokens.
 *
 * The client secret lives HERE (in Vercel env vars), never inside the desktop
 * binary. The client sends { code, client_id, code_verifier, grant_type,
 * redirect_uri } and this function adds `client_secret` server-side before
 * forwarding to Google's token endpoint.
 *
 * Required Vercel env vars:
 *   GOOGLE_CLIENT_SECRET   the OAuth Desktop Client Secret
 *   GOOGLE_CLIENT_ID       the OAuth Desktop Client ID (for audience validation)
 */
import { VercelRequest, VercelResponse } from '@vercel/node'

const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token'

export default async function handler(
  req: VercelRequest,
  res: VercelResponse
): Promise<void> {
  // Only allow POST
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method_not_allowed' })
    return
  }

  const { code, client_id, code_verifier, grant_type, redirect_uri } =
    req.body || {}

  if (!code || !client_id || !code_verifier || !redirect_uri) {
    res.status(400).json({ error: 'missing_required_parameters' })
    return
  }

  const clientSecret = process.env.GOOGLE_CLIENT_SECRET
  if (!clientSecret) {
    res.status(500).json({ error: 'server_not_configured' })
    return
  }

  try {
    const body = new URLSearchParams({
      code,
      client_id,
      code_verifier,
      grant_type: grant_type || 'authorization_code',
      redirect_uri,
      client_secret: clientSecret
    })

    const googleRes = await fetch(GOOGLE_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: body.toString()
    })

    const data = await googleRes.json()

    if (!googleRes.ok) {
      res.status(googleRes.status).json({
        error: 'google_token_exchange_failed',
        detail: data.error_description || data.error
      })
      return
    }

    res.status(200).json({
      access_token: data.access_token,
      id_token: data.id_token,
      expires_in: data.expires_in,
      token_type: data.token_type
    })
  } catch (error) {
    res.status(500).json({
      error: 'token_exchange_error',
      detail: error instanceof Error ? error.message : String(error)
    })
  }
}
