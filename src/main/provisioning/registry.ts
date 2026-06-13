import type { ProviderKind, ProviderDescriptor } from '../../shared/types'
import type { MailProvider } from './types'
import { genericImapProvider } from './genericImap'
import { googleWorkspaceProvider } from './google'
import { microsoftGraphProvider } from './microsoft'

const providers: Record<ProviderKind, MailProvider> = {
  'generic-imap': genericImapProvider,
  'google-workspace': googleWorkspaceProvider,
  'microsoft-graph': microsoftGraphProvider
}

export function getProvider(kind: ProviderKind): MailProvider {
  const p = providers[kind]
  if (!p) throw new Error(`Unknown provider: ${kind}`)
  return p
}

export function listProviderDescriptors(): ProviderDescriptor[] {
  return Object.values(providers).map((p) => p.descriptor)
}
