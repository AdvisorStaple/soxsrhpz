import type { AddAccountInput, ProviderDescriptor, ProvisionAccountSpec } from '../../shared/types'

export interface ProvisionContext {
  config: Record<string, string | number | boolean>
}

export interface ProvisionedAccount {
  email: string
  // If provided, the mailbox can be imported into local management with these
  // IMAP/SMTP coordinates and credentials.
  importable?: AddAccountInput
}

/**
 * A Provider knows how to create / suspend / delete mailboxes against a
 * specific backend (a self-hosted server, Google Workspace, Microsoft 365...).
 * Every provider here uses official, authorized APIs only.
 */
export interface MailProvider {
  descriptor: ProviderDescriptor
  /** Validate the connection/credentials before running a batch. */
  validate(ctx: ProvisionContext): Promise<void>
  createAccount(ctx: ProvisionContext, spec: ProvisionAccountSpec): Promise<ProvisionedAccount>
  suspendUser?(ctx: ProvisionContext, email: string): Promise<void>
  deleteUser?(ctx: ProvisionContext, email: string): Promise<void>
}

export function str(spec: Record<string, unknown>, key: string): string {
  const v = spec[key]
  if (v === undefined || v === null) return ''
  return String(v)
}

export function num(spec: Record<string, unknown>, key: string, fallback: number): number {
  const v = spec[key]
  if (v === undefined || v === null || v === '') return fallback
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

export function bool(spec: Record<string, unknown>, key: string): boolean {
  const v = spec[key]
  return v === true || v === 'true' || v === 1 || v === '1'
}
