import type { AccountConnector, ConnectContext, OAuthSpec, ProfileResult } from './types'
import { cfg, getJson } from './types'

export const amazonConnector: AccountConnector = {
  descriptor: {
    kind: 'amazon',
    name: 'Amazon',
    description:
      'Sign in with Amazon (Login with Amazon, OAuth2 + PKCE) and check liveness via the user ' +
      'profile endpoint. Create a Security Profile in the Amazon Developer console and add the ' +
      'loopback redirect below as an allowed return URL.',
    authMethod: 'oauth2-pkce',
    capabilities: { login: true, liveness: true, refresh: true, register: false },
    docsUrl: 'https://developer.amazon.com/loginwithamazon/console/site/lwa/overview.html',
    configFields: [
      { key: 'clientId', label: 'LWA Client ID', type: 'text', required: true },
      { key: 'clientSecret', label: 'LWA Client secret', type: 'password', required: false },
      { key: 'scopes', label: 'Scopes', type: 'text', required: false, default: 'profile' },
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
      authorizeUrl: 'https://www.amazon.com/ap/oa',
      tokenUrl: 'https://api.amazon.com/auth/o2/token',
      clientId: cfg(ctx.config, 'clientId'),
      clientSecret: cfg(ctx.config, 'clientSecret') || undefined,
      scopes: cfg(ctx.config, 'scopes', 'profile'),
      usePKCE: true,
      redirectPort: Number(cfg(ctx.config, 'redirectPort', '47813'))
    }
  },
  async probe(token: string): Promise<ProfileResult> {
    const u = await getJson('https://api.amazon.com/user/profile', {
      Authorization: `Bearer ${token}`
    })
    const email = String(u.email || u.user_id || '')
    return {
      accountKey: email,
      label: email || String(u.name || 'Amazon account'),
      meta: { name: String(u.name || ''), user_id: String(u.user_id || '') }
    }
  }
}
