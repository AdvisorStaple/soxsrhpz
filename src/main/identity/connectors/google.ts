import type { AccountConnector, ConnectContext, OAuthSpec, ProfileResult } from './types'
import { cfg, getJson } from './types'

export const googleConnector: AccountConnector = {
  descriptor: {
    kind: 'google',
    name: 'Google',
    description:
      'Sign in with Google (OAuth2 + PKCE) and check liveness via the OpenID userinfo ' +
      'endpoint. Create a Desktop OAuth client in Google Cloud Console and paste its ' +
      'Client ID (and secret).',
    authMethod: 'oauth2-pkce',
    capabilities: { login: true, liveness: true, refresh: true, register: false },
    docsUrl: 'https://console.cloud.google.com/apis/credentials',
    configFields: [
      { key: 'clientId', label: 'OAuth Client ID', type: 'text', required: true },
      { key: 'clientSecret', label: 'OAuth Client secret', type: 'password', required: false },
      {
        key: 'scopes',
        label: 'Scopes',
        type: 'text',
        required: false,
        default: 'openid email profile'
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
      authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
      tokenUrl: 'https://oauth2.googleapis.com/token',
      clientId: cfg(ctx.config, 'clientId'),
      clientSecret: cfg(ctx.config, 'clientSecret') || undefined,
      scopes: cfg(ctx.config, 'scopes', 'openid email profile'),
      usePKCE: true,
      redirectPort: Number(cfg(ctx.config, 'redirectPort', '47813')),
      extraAuthParams: { access_type: 'offline', prompt: 'consent' }
    }
  },
  async probe(token: string): Promise<ProfileResult> {
    const u = await getJson('https://openidconnect.googleapis.com/v1/userinfo', {
      Authorization: `Bearer ${token}`
    })
    const email = String(u.email || u.sub || '')
    return {
      accountKey: email,
      label: email || String(u.name || 'Google account'),
      meta: {
        name: String(u.name || ''),
        sub: String(u.sub || ''),
        picture: String(u.picture || '')
      }
    }
  }
}
