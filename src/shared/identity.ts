// Shared types for the universal account (identity) manager. These are used by
// both the Electron main process and the renderer.
//
// Compliance note: this subsystem manages accounts the user already owns. It
// signs in via official OAuth2 / token APIs, checks liveness, and refreshes
// tokens. It does NOT automate consumer sign-up flows or defeat anti-abuse
// controls. "Registration" is only offered where an official, authorized
// provisioning API exists (e.g. Workspace / 365 admin APIs).

export type ConnectorKind =
  | 'google'
  | 'github'
  | 'microsoft'
  | 'amazon'
  | 'generic-oauth2'
  | 'generic-token'

/** Liveness/health of a stored identity. */
export type IdentityStatus = 'unknown' | 'alive' | 'expired' | 'reauth' | 'error'

export type AuthMethod = 'oauth2-pkce' | 'oauth2-secret' | 'token'

export interface ConnectorCapabilities {
  /** Interactive sign-in (OAuth quick login or token import). */
  login: boolean
  /** Can probe whether the account is still alive/valid. */
  liveness: boolean
  /** Can refresh access tokens without user interaction. */
  refresh: boolean
  /** Official authorized account creation exists (not consumer sign-up). */
  register: boolean
}

export interface ConnectorConfigField {
  key: string
  label: string
  type: 'text' | 'password' | 'number'
  required: boolean
  placeholder?: string
  help?: string
  /** Optional default value shown in the form. */
  default?: string
}

/** Renderer-facing description of a connector (drives the Connect form). */
export interface ConnectorDescriptor {
  kind: ConnectorKind
  name: string
  description: string
  authMethod: AuthMethod
  capabilities: ConnectorCapabilities
  configFields: ConnectorConfigField[]
  docsUrl?: string
}

/** A managed identity (renderer-safe: never carries tokens). */
export interface IdentityAccount {
  id: string
  connector: ConnectorKind
  label: string
  accountKey: string
  status: IdentityStatus
  lastCheckedAt?: number
  lastError?: string
  scopes?: string
  expiresAt?: number
  hasRefreshToken: boolean
  createdAt: number
  updatedAt: number
  meta?: Record<string, string>
  tags: string[]
  notes?: string
}

export interface ConnectRequest {
  connector: ConnectorKind
  /** Connector config (client id/secret, urls, scopes, redirect port, ...). */
  config: Record<string, string>
  /** For token-based connectors: the bearer/API token to import. */
  token?: string
  /** Optional label override. */
  label?: string
}

export interface LivenessCheckRequest {
  ids: string[]
  concurrency: number
}

export interface LivenessResult {
  id: string
  accountKey: string
  status: IdentityStatus
  error?: string
  checkedAt: number
}

export interface IdentityProgressEvent {
  jobId: string
  total: number
  completed: number
  alive: number
  failed: number
  lastResult?: LivenessResult
  done: boolean
}
