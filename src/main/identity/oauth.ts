import { BrowserWindow } from 'electron'
import { createServer, type Server } from 'http'
import { createHash, randomBytes } from 'crypto'
import type { OAuthSpec } from './connectors/types'

export interface TokenSet {
  accessToken: string
  refreshToken?: string
  idToken?: string
  /** Absolute expiry in epoch ms, if the provider returned expires_in. */
  expiresAt?: number
  scopes?: string
}

function base64url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function pkce(): { verifier: string; challenge: string } {
  const verifier = base64url(randomBytes(32))
  const challenge = base64url(createHash('sha256').update(verifier).digest())
  return { verifier, challenge }
}

const DONE_HTML = `<!doctype html><html><head><meta charset="utf-8"><title>Signed in</title>
<style>body{font-family:system-ui;background:#0f172a;color:#e2e8f0;display:flex;
align-items:center;justify-content:center;height:100vh;margin:0}
.card{text-align:center}</style></head>
<body><div class="card"><h2>✓ Authorization received</h2>
<p>You can close this window and return to the app.</p></div></body></html>`

/** Wait for the loopback redirect and return the authorization code. */
function waitForCode(
  port: number,
  expectedState: string
): { server: Server; promise: Promise<string> } {
  let resolveFn: (code: string) => void
  let rejectFn: (err: Error) => void
  const promise = new Promise<string>((resolve, reject) => {
    resolveFn = resolve
    rejectFn = reject
  })
  const server = createServer((req, res) => {
    const url = new URL(req.url || '/', `http://127.0.0.1:${port}`)
    if (url.pathname !== '/callback') {
      res.writeHead(404).end()
      return
    }
    const err = url.searchParams.get('error')
    const code = url.searchParams.get('code')
    const state = url.searchParams.get('state')
    res.writeHead(200, { 'content-type': 'text/html' }).end(DONE_HTML)
    if (err) return rejectFn(new Error(`Authorization denied: ${err}`))
    if (state !== expectedState) return rejectFn(new Error('OAuth state mismatch'))
    if (!code) return rejectFn(new Error('No authorization code returned'))
    resolveFn(code)
  })
  return { server, promise }
}

async function exchange(spec: OAuthSpec, params: Record<string, string>): Promise<TokenSet> {
  const body = new URLSearchParams(params)
  const res = await fetch(spec.tokenUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      Accept: 'application/json'
    },
    body
  })
  const text = await res.text()
  if (!res.ok) {
    throw new Error(`Token endpoint ${res.status}: ${text.slice(0, 300)}`)
  }
  let json: Record<string, unknown>
  try {
    json = JSON.parse(text)
  } catch {
    // Some endpoints return urlencoded; parse as a fallback.
    json = Object.fromEntries(new URLSearchParams(text)) as Record<string, unknown>
  }
  if (json.error) {
    throw new Error(`Token error: ${String(json.error_description || json.error)}`)
  }
  const accessToken = String(json.access_token || '')
  if (!accessToken) throw new Error('No access_token in token response')
  const expiresIn = Number(json.expires_in)
  return {
    accessToken,
    refreshToken: json.refresh_token ? String(json.refresh_token) : undefined,
    idToken: json.id_token ? String(json.id_token) : undefined,
    expiresAt: Number.isFinite(expiresIn) ? Date.now() + expiresIn * 1000 : undefined,
    scopes: json.scope ? String(json.scope) : spec.scopes
  }
}

/**
 * Run an OAuth2 Authorization-Code flow (with PKCE when enabled) using an
 * embedded BrowserWindow for the consent screen and a loopback redirect.
 */
export async function runAuthCodeFlow(spec: OAuthSpec): Promise<TokenSet> {
  if (!spec.clientId) throw new Error('Client ID is required')
  const redirectUri = `http://127.0.0.1:${spec.redirectPort}/callback`
  const state = base64url(randomBytes(16))
  const { verifier, challenge } = pkce()

  const authUrl = new URL(spec.authorizeUrl)
  authUrl.searchParams.set('response_type', 'code')
  authUrl.searchParams.set('client_id', spec.clientId)
  authUrl.searchParams.set('redirect_uri', redirectUri)
  authUrl.searchParams.set('scope', spec.scopes)
  authUrl.searchParams.set('state', state)
  if (spec.usePKCE) {
    authUrl.searchParams.set('code_challenge', challenge)
    authUrl.searchParams.set('code_challenge_method', 'S256')
  }
  for (const [k, v] of Object.entries(spec.extraAuthParams || {})) {
    authUrl.searchParams.set(k, v)
  }

  const { server, promise } = waitForCode(spec.redirectPort, state)
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(spec.redirectPort, '127.0.0.1', () => resolve())
  })

  const authWindow = new BrowserWindow({
    width: 520,
    height: 680,
    title: 'Sign in',
    autoHideMenuBar: true,
    webPreferences: { nodeIntegration: false, contextIsolation: true }
  })

  try {
    await authWindow.loadURL(authUrl.toString())
    const code = await Promise.race<string>([
      promise,
      new Promise<string>((_, reject) =>
        authWindow.on('closed', () => reject(new Error('Sign-in window was closed')))
      )
    ])

    const tokenParams: Record<string, string> = {
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      client_id: spec.clientId
    }
    if (spec.usePKCE) tokenParams.code_verifier = verifier
    if (spec.clientSecret) tokenParams.client_secret = spec.clientSecret

    return await exchange(spec, tokenParams)
  } finally {
    server.close()
    if (!authWindow.isDestroyed()) authWindow.destroy()
  }
}

/** Refresh an access token using a stored refresh token. */
export async function refreshAccessToken(spec: OAuthSpec, refreshToken: string): Promise<TokenSet> {
  const params: Record<string, string> = {
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: spec.clientId
  }
  if (spec.clientSecret) params.client_secret = spec.clientSecret
  const next = await exchange(spec, params)
  // Providers often omit a new refresh token on refresh; keep the old one.
  if (!next.refreshToken) next.refreshToken = refreshToken
  return next
}
