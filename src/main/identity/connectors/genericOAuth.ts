import type { AccountConnector, ConnectContext, OAuthSpec, ProfileResult } from './types'
import { cfg, getJson } from './types'

/** Pick the first present, non-empty field from a JSON object. */
function pick(obj: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    const v = obj[k]
    if (v !== undefined && v !== null && String(v) !== '') return String(v)
  }
  return ''
}

export const genericOAuthConnector: AccountConnector = {
  descriptor: {
    kind: 'generic-oauth2',
    name: 'Generic OAuth2',
    description:
      'Any standards-compliant OAuth2 Authorization-Code provider. Provide the authorize/token ' +
      'URLs, client credentials, scopes, and a profile (liveness) endpoint. PKCE is used by ' +
      'default. Use this to extend to new services without code changes.',
    authMethod: 'oauth2-pkce',
    capabilities: { login: true, liveness: true, refresh: true, register: false },
    configFields: [
      { key: 'authorizeUrl', label: 'Authorize URL', type: 'text', required: true },
      { key: 'tokenUrl', label: 'Token URL', type: 'text', required: true },
      { key: 'clientId', label: 'Client ID', type: 'text', required: true },
      { key: 'clientSecret', label: 'Client secret', type: 'password', required: false },
      {
        key: 'scopes',
        label: 'Scopes',
        type: 'text',
        required: false,
        default: 'openid profile email'
      },
      { key: 'profileUrl', label: 'Profile / liveness URL', type: 'text', required: true },
      {
        key: 'keyField',
        label: 'Account-key JSON field',
        type: 'text',
        required: false,
        default: 'email',
        help: 'Which field in the profile JSON identifies the account (e.g. email, sub, login).'
      },
      {
        key: 'redirectPort',
        label: 'Loopback redirect port',
        type: 'number',
        required: false,
        default: '47813'
      }
    ]
  },
  oauth(ctx: ConnectContext): OAuthSpec {
    return {
      authorizeUrl: cfg(ctx.config, 'authorizeUrl'),
      tokenUrl: cfg(ctx.config, 'tokenUrl'),
      clientId: cfg(ctx.config, 'clientId'),
      clientSecret: cfg(ctx.config, 'clientSecret') || undefined,
      scopes: cfg(ctx.config, 'scopes', 'openid profile email'),
      usePKCE: true,
      redirectPort: Number(cfg(ctx.config, 'redirectPort', '47813'))
    }
  },
  async probe(token: string, ctx: ConnectContext): Promise<ProfileResult> {
    const u = await getJson(cfg(ctx.config, 'profileUrl'), { Authorization: `Bearer ${token}` })
    const keyField = cfg(ctx.config, 'keyField', 'email')
    const key = pick(u, [keyField, 'email', 'sub', 'login', 'id', 'user_id'])
    return { accountKey: key, label: key || 'OAuth account', meta: { keyField } }
  }
}
