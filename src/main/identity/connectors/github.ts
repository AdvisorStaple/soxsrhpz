import type { AccountConnector, ConnectContext, OAuthSpec, ProfileResult } from './types'
import { cfg, getJson } from './types'

export const githubConnector: AccountConnector = {
  descriptor: {
    kind: 'github',
    name: 'GitHub',
    description:
      'Sign in with GitHub (OAuth App) and check liveness via GET /user. Register an OAuth ' +
      'App at github.com/settings/developers with the callback URL set to the loopback port ' +
      'below. GitHub OAuth App tokens do not expire, so no refresh is needed.',
    authMethod: 'oauth2-secret',
    capabilities: { login: true, liveness: true, refresh: false, register: false },
    docsUrl: 'https://github.com/settings/developers',
    configFields: [
      { key: 'clientId', label: 'OAuth App Client ID', type: 'text', required: true },
      { key: 'clientSecret', label: 'OAuth App Client secret', type: 'password', required: true },
      { key: 'scopes', label: 'Scopes', type: 'text', required: false, default: 'read:user' },
      {
        key: 'redirectPort',
        label: 'Callback port (register http://127.0.0.1:PORT/callback)',
        type: 'number',
        required: false,
        default: '47813'
      }
    ]
  },
  oauth(ctx: ConnectContext): OAuthSpec {
    return {
      authorizeUrl: 'https://github.com/login/oauth/authorize',
      tokenUrl: 'https://github.com/login/oauth/access_token',
      clientId: cfg(ctx.config, 'clientId'),
      clientSecret: cfg(ctx.config, 'clientSecret') || undefined,
      scopes: cfg(ctx.config, 'scopes', 'read:user'),
      usePKCE: false,
      redirectPort: Number(cfg(ctx.config, 'redirectPort', '47813')),
      acceptJson: true
    }
  },
  async probe(token: string): Promise<ProfileResult> {
    const u = await getJson('https://api.github.com/user', {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'mail-manager-account-tool'
    })
    const login = String(u.login || '')
    return {
      accountKey: login,
      label: login || String(u.name || 'GitHub account'),
      meta: {
        name: String(u.name || ''),
        id: String(u.id || ''),
        html_url: String(u.html_url || '')
      }
    }
  }
}
