// Shared types used by both the Electron main process and the renderer.

export type ProviderKind = 'generic-imap' | 'google-workspace' | 'microsoft-graph'

export type AccountStatus = 'active' | 'suspended' | 'deleted'

export interface ImapConfig {
  host: string
  port: number
  secure: boolean // true => implicit TLS (993), false => STARTTLS / plain
}

export interface SmtpConfig {
  host: string
  port: number
  secure: boolean // true => implicit TLS (465)
}

/**
 * A managed mailbox. Credentials (password / tokens) are stored encrypted at
 * rest via Electron safeStorage and never sent to the renderer in clear text.
 */
export interface MailAccount {
  id: string
  displayName: string
  email: string
  username: string
  providerKind: ProviderKind
  imap: ImapConfig
  smtp: SmtpConfig
  status: AccountStatus
  tags: string[]
  createdAt: number
  updatedAt: number
  notes?: string
  // Marker: whether an (encrypted) secret is stored for this account.
  hasSecret: boolean
}

// Input used when adding / importing an existing mailbox.
export interface AddAccountInput {
  displayName: string
  email: string
  username: string
  password: string
  providerKind: ProviderKind
  imap: ImapConfig
  smtp: SmtpConfig
  tags?: string[]
  notes?: string
}

export interface ConnectionTestResult {
  imapOk: boolean
  smtpOk: boolean
  imapError?: string
  smtpError?: string
}

export interface MessageSummary {
  uid: number
  seq: number
  subject: string
  from: string
  to: string
  date: string
  seen: boolean
  snippet: string
}

export interface MessageDetail extends MessageSummary {
  text: string
  html: string | null
}

export interface SendMailInput {
  to: string
  cc?: string
  subject: string
  text?: string
  html?: string
}

// ---- Provisioning (compliant account creation) ----

export interface ProviderFieldSpec {
  key: string
  label: string
  type: 'text' | 'password' | 'number' | 'boolean'
  required: boolean
  placeholder?: string
  default?: string
  help?: string
}

export interface ProviderDescriptor {
  kind: ProviderKind
  name: string
  description: string
  /** Fields required to configure the provider connection (admin creds, server, ...). */
  configFields: ProviderFieldSpec[]
  /** Fields required per account to be created. */
  accountFields: ProviderFieldSpec[]
}

export interface ProvisionAccountSpec {
  // Free-form key/value matching the provider's accountFields.
  [key: string]: string | number | boolean
}

export interface ProvisionRequest {
  providerKind: ProviderKind
  config: Record<string, string | number | boolean>
  accounts: ProvisionAccountSpec[]
  concurrency: number
  /** Whether to import successfully provisioned mailboxes into local management. */
  importToStore: boolean
}

export interface ProvisionItemResult {
  index: number
  email: string
  ok: boolean
  error?: string
  importedAccountId?: string
}

export interface JobProgressEvent {
  jobId: string
  total: number
  completed: number
  succeeded: number
  failed: number
  lastResult?: ProvisionItemResult
  done: boolean
}

export interface IpcResult<T> {
  ok: boolean
  data?: T
  error?: string
}
