import type { AccountConnector, ConnectContext, ProfileResult } from './types'
import { cfg } from './types'

function pick(obj: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    const v = obj[k]
    if (v !== undefined && v !== null && String(v) !== '') return String(v)
  }
  return ''
}

/**
 * Token / API-key based connector: the user imports a long-lived token (e.g. a
 * GitHub PAT, a service API key) and liveness is checked by calling a profile
 * endpoint with it. No OAuth flow; nothing to refresh.
 */
export const genericTokenConnector: AccountConnector = {
  descriptor: {
    kind: 'generic-token',
    name: 'Generic API token',
    description:
      'Import an existing bearer token / API key and check liveness by calling a profile ' +
      'endpoint with it. Works for PATs (e.g. GitHub) and any service that accepts a token ' +
      'header. No interactive login and no refresh.',
    authMethod: 'token',
    capabilities: { login: true, liveness: true, refresh: false, register: false },
    configFields: [
      {
        key: 'profileUrl',
        label: 'Profile / liveness URL',
        type: 'text',
        required: true,
        placeholder: 'https://api.github.com/user'
      },
      {
        key: 'headerName',
        label: 'Auth header name',
        type: 'text',
        required: false,
        default: 'Authorization'
      },
      {
        key: 'tokenPrefix',
        label: 'Token prefix',
        type: 'text',
        required: false,
        default: 'Bearer '
      },
      {
        key: 'extraHeader',
        label: 'Extra header (name: value)',
        type: 'text',
        required: false,
        placeholder: 'Accept: application/vnd.github+json',
        help: 'Optional single extra header, e.g. an Accept header some APIs require.'
      },
      {
        key: 'keyField',
        label: 'Account-key JSON field',
        type: 'text',
        required: false,
        default: 'login'
      }
    ]
  },
  async probe(token: string, ctx: ConnectContext): Promise<ProfileResult> {
    const headerName = cfg(ctx.config, 'headerName', 'Authorization')
    const prefix = ctx.config.tokenPrefix !== undefined ? String(ctx.config.tokenPrefix) : 'Bearer '
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'User-Agent': 'mail-manager-account-tool',
      [headerName]: `${prefix}${token}`
    }
    const extra = cfg(ctx.config, 'extraHeader')
    if (extra && extra.includes(':')) {
      const idx = extra.indexOf(':')
      headers[extra.slice(0, idx).trim()] = extra.slice(idx + 1).trim()
    }
    const res = await fetch(cfg(ctx.config, 'profileUrl'), { headers })
    if (!res.ok) {
      const body = await res.text().catch(() => '')
      throw new Error(
        `HTTP ${res.status} ${res.statusText}${body ? ` — ${body.slice(0, 200)}` : ''}`
      )
    }
    const u = (await res.json()) as Record<string, unknown>
    const keyField = cfg(ctx.config, 'keyField', 'login')
    const key = pick(u, [keyField, 'login', 'email', 'username', 'name', 'id'])
    return { accountKey: key, label: key || 'Token account', meta: {} }
  }
}
