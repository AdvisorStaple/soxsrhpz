import { createServer, type Server, type IncomingMessage, type ServerResponse } from 'http'
import type { AccountStore } from './store'
import { graphListMessages, graphGetMessage } from './mail/graph'
import { extractVerificationCode } from './verification'

let server: Server | null = null
let actualPort = 18632

function json(res: ServerResponse, status: number, data: unknown): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  })
  res.end(JSON.stringify(data, null, 2))
}

function parseQuery(url: string): Record<string, string> {
  const idx = url.indexOf('?')
  if (idx < 0) return {}
  const params = new URLSearchParams(url.slice(idx + 1))
  const result: Record<string, string> = {}
  for (const [k, v] of params) result[k] = v
  return result
}

function getPath(url: string): string {
  const idx = url.indexOf('?')
  return idx >= 0 ? url.slice(0, idx) : url
}

async function handleRequest(
  req: IncomingMessage,
  res: ServerResponse,
  store: AccountStore
): Promise<void> {
  const url = req.url ?? '/'

  if (req.method === 'OPTIONS') {
    json(res, 200, { ok: true })
    return
  }

  const path = getPath(url)
  const query = parseQuery(url)

  if (path === '/api/code' || path === '/api/code/') {
    const email = query.email
    if (!email) {
      json(res, 400, { error: 'Missing email parameter' })
      return
    }

    const accounts = store.list()
    const account = accounts.find((a) => a.email.toLowerCase() === email.toLowerCase())
    if (!account) {
      json(res, 404, { error: `Account not found: ${email}` })
      return
    }

    if (account.authType !== 'oauth' || !account.clientId) {
      json(res, 400, { error: 'Account does not support OAuth mail reading' })
      return
    }

    const secretData = store.getSecretData(account.id)
    if (!secretData?.refreshToken) {
      json(res, 400, { error: 'No refresh token for this account' })
      return
    }

    try {
      const messages = await graphListMessages(account.clientId, secretData.refreshToken, 10)
      for (const msg of messages.slice(0, 5)) {
        const full = await graphGetMessage(account.clientId, secretData.refreshToken, msg.id)
        const code = extractVerificationCode(full.subject, full.body, full.bodyPreview)
        if (code) {
          json(res, 200, {
            code,
            email: account.email,
            from: full.from,
            subject: full.subject,
            date: full.date,
            time: new Date().toISOString()
          })
          return
        }
      }
      json(res, 200, { code: null, email: account.email, message: 'No verification code found' })
    } catch (err) {
      json(res, 500, {
        error: err instanceof Error ? err.message : String(err)
      })
    }
    return
  }

  if (path === '/api/emails' || path === '/api/emails/') {
    const email = query.email
    if (!email) {
      json(res, 400, { error: 'Missing email parameter' })
      return
    }

    const accounts = store.list()
    const account = accounts.find((a) => a.email.toLowerCase() === email.toLowerCase())
    if (!account) {
      json(res, 404, { error: `Account not found: ${email}` })
      return
    }

    if (account.authType !== 'oauth' || !account.clientId) {
      json(res, 400, { error: 'Account does not support OAuth mail reading' })
      return
    }

    const secretData = store.getSecretData(account.id)
    if (!secretData?.refreshToken) {
      json(res, 400, { error: 'No refresh token for this account' })
      return
    }

    const limit = Math.min(Number(query.limit) || 10, 50)
    try {
      const messages = await graphListMessages(account.clientId, secretData.refreshToken, limit)
      json(res, 200, { email: account.email, count: messages.length, messages })
    } catch (err) {
      json(res, 500, {
        error: err instanceof Error ? err.message : String(err)
      })
    }
    return
  }

  if (path === '/api/accounts' || path === '/api/accounts/') {
    const accounts = store.list().map((a) => ({
      id: a.id,
      email: a.email,
      displayName: a.displayName,
      status: a.status,
      group: a.group,
      authType: a.authType,
      providerKind: a.providerKind
    }))
    json(res, 200, { count: accounts.length, accounts })
    return
  }

  if (path === '/api/port' || path === '/api/port/') {
    json(res, 200, { port: actualPort })
    return
  }

  json(res, 404, { error: 'Not found' })
}

export function startApiServer(store: AccountStore, port = 18632): void {
  if (server) return

  server = createServer((req, res) => {
    handleRequest(req, res, store).catch((err) => {
      json(res, 500, { error: err instanceof Error ? err.message : String(err) })
    })
  })

  server.listen(port, '127.0.0.1', () => {
    actualPort = port
    console.log(`[API] Mail Manager API server running on http://127.0.0.1:${port}`)
  })

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.warn(`[API] Port ${port} in use, trying ${port + 1}`)
      server = null
      startApiServer(store, port + 1)
    } else {
      console.error('[API] Server error:', err)
    }
  })
}

export function getApiPort(): number {
  return actualPort
}

export function stopApiServer(): void {
  if (server) {
    server.close()
    server = null
    console.log('[API] Server stopped')
  }
}

export function isApiRunning(): boolean {
  return server !== null && server.listening
}
