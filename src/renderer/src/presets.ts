import type { ImapConfig, ProviderKind, SmtpConfig } from '../../shared/types'

export interface ServerPreset {
  id: string
  label: string
  providerKind: ProviderKind
  imap: ImapConfig
  smtp: SmtpConfig
}

export const PRESETS: ServerPreset[] = [
  {
    id: 'greenmail',
    label: 'GreenMail (local test server)',
    providerKind: 'generic-imap',
    imap: { host: '127.0.0.1', port: 3143, secure: false },
    smtp: { host: '127.0.0.1', port: 3025, secure: false }
  },
  {
    id: 'gmail',
    label: 'Gmail / Google Workspace',
    providerKind: 'google-workspace',
    imap: { host: 'imap.gmail.com', port: 993, secure: true },
    smtp: { host: 'smtp.gmail.com', port: 465, secure: true }
  },
  {
    id: 'outlook',
    label: 'Outlook / Microsoft 365',
    providerKind: 'microsoft-graph',
    imap: { host: 'outlook.office365.com', port: 993, secure: true },
    smtp: { host: 'smtp.office365.com', port: 587, secure: false }
  },
  {
    id: 'custom',
    label: 'Custom / self-hosted',
    providerKind: 'generic-imap',
    imap: { host: '', port: 993, secure: true },
    smtp: { host: '', port: 465, secure: true }
  }
]

export const PROVIDER_LABELS: Record<ProviderKind, string> = {
  'generic-imap': 'Generic IMAP/SMTP',
  'google-workspace': 'Google Workspace',
  'microsoft-graph': 'Microsoft 365'
}
