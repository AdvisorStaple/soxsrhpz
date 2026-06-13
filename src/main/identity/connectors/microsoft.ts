import type { AccountConnector, ConnectContext, OAuthSpec, ProfileResult } from './types'
import { cfg, getJson } from './types'

export const microsoftConnector: AccountConnector = {
  descriptor: {
    kind: 'microsoft',
    name: 'Microsoft',
    description:
      'Sign in with Microsoft / Entra (OAuth2 + PKCE) and check liveness via Microsoft Graph ' +
      '/me. Register an app at the Entra portal; a public client with the redirect below works ' +
      'without a secret. The offline_access scope enables token refresh.',
    authMethod: 'oauth2-pkce',
    capabilities: { login: true, liveness: true, refresh: true, register: false },
    docsUrl: 'https://entra.microsoft.com/',
    configFields: [
      { key: 'clientId', label: 'Application (client) ID', type: 'text', required: true },
      {
        key: 'clientSecret',
        label: 'Client secret (optional for public client)',
        type: 'password',
        required: false
      },
      { key: 'tenant', label: 'Tenant', type: 'text', required: false, default: 'common' },
      {
        key: 'scopes',
        label: 'Scopes',
        type: 'text',
        required: false,
        default: 'openid profile offline_access User.Read'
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
    const tenant = cfg(ctx.config, 'tenant', 'common')
    return {
      authorizeUrl: `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize`,
      tokenUrl: `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`,
      clientId: cfg(ctx.config, 'clientId'),
      clientSecret: cfg(ctx.config, 'clientSecret') || undefined,
      scopes: cfg(ctx.config, 'scopes', 'openid profile offline_access User.Read'),
      usePKCE: true,
      redirectPort: Number(cfg(ctx.config, 'redirectPort', '47813'))
    }
  },
  async probe(token: string): Promise<ProfileResult> {
    const u = await getJson('https://graph.microsoft.com/v1.0/me', {
      Authorization: `Bearer ${token}`
    })
    const key = String(u.userPrincipalName || u.mail || u.id || '')
    return {
      accountKey: key,
      label: key || String(u.displayName || 'Microsoft account'),
      meta: { displayName: String(u.displayName || ''), id: String(u.id || '') }
    }
  }
}
