import type { ConnectorDescriptor } from '../../../shared/identity'

export interface ConnectContext {
  config: Record<string, string>
  /** For token connectors: the raw imported token. */
  token?: string
}

/** OAuth2 endpoints + app credentials resolved from connector config. */
export interface OAuthSpec {
  authorizeUrl: string
  tokenUrl: string
  clientId: string
  clientSecret?: string
  scopes: string
  /** Use PKCE (S256). */
  usePKCE: boolean
  /** Fixed loopback redirect port (so it can be pre-registered with the provider). */
  redirectPort: number
  /** Extra params appended to the authorize URL (e.g. access_type=offline). */
  extraAuthParams?: Record<string, string>
  /** Send token-exchange body as JSON-accepting form (GitHub needs Accept: json). */
  acceptJson?: boolean
}

export interface ProfileResult {
  /** Stable unique key within the connector (email / login / sub). */
  accountKey: string
  /** Human label for the list. */
  label: string
  meta?: Record<string, string>
}

/**
 * An AccountConnector knows how to sign in to a service, probe an account's
 * liveness, and (via OAuth) refresh tokens. Add a new service by implementing
 * this interface and registering it.
 */
export interface AccountConnector {
  descriptor: ConnectorDescriptor
  /**
   * Resolve OAuth endpoints/credentials from config. Omit for token-only
   * connectors (login just stores+probes the imported token).
   */
  oauth?(ctx: ConnectContext): OAuthSpec
  /** Probe liveness with an access/bearer token; resolves a profile or throws. */
  probe(token: string, ctx: ConnectContext): Promise<ProfileResult>
}

export function cfg(config: Record<string, string>, key: string, fallback = ''): string {
  const v = config[key]
  return v === undefined || v === null || v === '' ? fallback : String(v)
}

/** Small fetch helper that throws a useful error on non-2xx. */
export async function getJson(
  url: string,
  headers: Record<string, string>
): Promise<Record<string, unknown>> {
  const res = await fetch(url, { headers: { Accept: 'application/json', ...headers } })
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new Error(`HTTP ${res.status} ${res.statusText}${body ? ` — ${body.slice(0, 200)}` : ''}`)
  }
  return (await res.json()) as Record<string, unknown>
}
