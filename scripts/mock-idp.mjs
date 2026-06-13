// Minimal mock OAuth2 + identity provider for end-to-end testing of the
// account vault's OAuth quick-login, token refresh, and liveness checks.
//
//   node scripts/mock-idp.mjs [port]
//
// Endpoints:
//   GET  /authorize  consent screen with multiple demo users (issues a code)
//   POST /token      authorization_code + refresh_token grants (verifies PKCE)
//   GET  /userinfo   Bearer access-token -> profile (401 if invalid/expired)
//   GET  /apitoken   header token -> profile (for the generic-token connector)
import { createServer } from 'http'
import { createHash } from 'crypto'

const PORT = Number(process.argv[2] || 9988)
const BASE = `http://127.0.0.1:${PORT}`

const USERS = {
  alice: { sub: 'u-alice', email: 'alice@example.com', name: 'Alice Example' },
  bob: { sub: 'u-bob', email: 'bob@example.com', name: 'Bob Example' },
  carol: { sub: 'u-carol', email: 'carol@example.com', name: 'Carol Example' }
}
// Static API tokens for the generic-token connector demo.
const API_TOKENS = { 'tok-alive': USERS.alice }

const codes = new Map() // code -> { user, challenge, redirectUri }
const access = new Map() // token -> { user, exp }
const refresh = new Map() // token -> user

let seq = 0
const mint = (p) => `${p}-${Date.now().toString(36)}-${seq++}`

function b64url(buf) {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'content-type': 'application/json', ...headers })
  res.end(typeof body === 'string' ? body : JSON.stringify(body))
}

function consentPage(q) {
  const buttons = Object.keys(USERS)
    .map((u) => {
      const code = mint('code')
      codes.set(code, {
        user: u,
        challenge: q.get('code_challenge') || '',
        redirectUri: q.get('redirect_uri') || ''
      })
      const url = `${q.get('redirect_uri')}?code=${code}&state=${encodeURIComponent(q.get('state') || '')}`
      const usr = USERS[u]
      return `<a class="btn" href="${url}"><b>${usr.name}</b><span>${usr.email}</span></a>`
    })
    .join('')
  return `<!doctype html><html><head><meta charset="utf-8"><title>Mock SSO</title>
<style>body{font-family:system-ui;background:#0f172a;color:#e2e8f0;margin:0;
display:flex;align-items:center;justify-content:center;height:100vh}
.card{background:#171a21;border:1px solid #2a2f3a;border-radius:14px;padding:28px 30px;width:360px}
h2{margin:0 0 4px}.sub{color:#9aa3b2;font-size:13px;margin:0 0 18px}
.btn{display:flex;flex-direction:column;gap:2px;text-decoration:none;color:#e2e8f0;
background:#1e222b;border:1px solid #2a2f3a;border-radius:10px;padding:12px 14px;margin-bottom:10px}
.btn:hover{border-color:#4c8bf5}.btn span{color:#9aa3b2;font-size:12px}
.app{color:#4c8bf5;font-weight:600}</style></head>
<body><div class="card"><h2>Mock SSO</h2>
<p class="sub">App <span class="app">${q.get('client_id') || 'demo'}</span> requests
scope <code>${q.get('scope') || ''}</code>. Choose an account to authorize:</p>
${buttons}</div></body></html>`
}

const server = createServer((req, res) => {
  const url = new URL(req.url, BASE)
  const path = url.pathname

  if (path === '/authorize' && req.method === 'GET') {
    res.writeHead(200, { 'content-type': 'text/html' })
    res.end(consentPage(url.searchParams))
    return
  }

  if (path === '/token' && req.method === 'POST') {
    let body = ''
    req.on('data', (c) => (body += c))
    req.on('end', () => {
      const p = new URLSearchParams(body)
      const grant = p.get('grant_type')
      if (grant === 'authorization_code') {
        const rec = codes.get(p.get('code'))
        if (!rec) return send(res, 400, { error: 'invalid_grant' })
        codes.delete(p.get('code'))
        // Verify PKCE S256 when a challenge was issued.
        if (rec.challenge) {
          const verifier = p.get('code_verifier') || ''
          const calc = b64url(createHash('sha256').update(verifier).digest())
          if (calc !== rec.challenge) return send(res, 400, { error: 'invalid_grant', error_description: 'PKCE mismatch' })
        }
        const at = mint('at')
        const rt = mint('rt')
        access.set(at, { user: rec.user, exp: Date.now() + 3600_000 })
        refresh.set(rt, rec.user)
        return send(res, 200, {
          access_token: at,
          refresh_token: rt,
          token_type: 'Bearer',
          expires_in: 3600,
          scope: 'openid email profile'
        })
      }
      if (grant === 'refresh_token') {
        const user = refresh.get(p.get('refresh_token'))
        if (!user) return send(res, 400, { error: 'invalid_grant' })
        const at = mint('at')
        access.set(at, { user, exp: Date.now() + 3600_000 })
        return send(res, 200, { access_token: at, token_type: 'Bearer', expires_in: 3600 })
      }
      return send(res, 400, { error: 'unsupported_grant_type' })
    })
    return
  }

  if (path === '/userinfo' && req.method === 'GET') {
    const auth = req.headers['authorization'] || ''
    const token = auth.replace(/^Bearer\s+/i, '')
    const rec = access.get(token)
    if (!rec || rec.exp < Date.now()) return send(res, 401, { error: 'invalid_token' })
    return send(res, 200, USERS[rec.user])
  }

  if (path === '/apitoken' && req.method === 'GET') {
    const auth = req.headers['authorization'] || ''
    const token = auth.replace(/^Bearer\s+/i, '')
    const user = API_TOKENS[token]
    if (!user) return send(res, 401, { error: 'invalid_token' })
    return send(res, 200, user)
  }

  send(res, 404, { error: 'not_found' })
})

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[mock-idp] listening on ${BASE}`)
  console.log(`  authorize: ${BASE}/authorize`)
  console.log(`  token:     ${BASE}/token`)
  console.log(`  userinfo:  ${BASE}/userinfo`)
  console.log(`  apitoken:  ${BASE}/apitoken  (valid token: tok-alive)`)
})
