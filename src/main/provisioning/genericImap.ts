import type { MailProvider, ProvisionContext, ProvisionedAccount } from './types'
import { str, num, bool } from './types'
import type {
  ImapConfig,
  ProviderDescriptor,
  ProvisionAccountSpec,
  SmtpConfig
} from '../../shared/types'
import { imapVerify } from '../mail/imap'

const descriptor: ProviderDescriptor = {
  kind: 'generic-imap',
  name: 'Generic IMAP/SMTP server',
  description:
    'For self-hosted mail servers (Mailcow / Mailu / Dovecot) and test servers (GreenMail). ' +
    'Registers a mailbox by authenticating against the server. Servers configured to ' +
    'auto-provision on first login (e.g. GreenMail) will create the account automatically; ' +
    'others require the mailbox to already exist (created via the server admin tooling).',
  configFields: [
    {
      key: 'imapHost',
      label: 'IMAP host',
      type: 'text',
      required: true,
      placeholder: '127.0.0.1',
      default: '127.0.0.1'
    },
    {
      key: 'imapPort',
      label: 'IMAP port',
      type: 'number',
      required: true,
      placeholder: '3143',
      default: '3143'
    },
    { key: 'imapSecure', label: 'IMAP implicit TLS', type: 'boolean', required: false },
    {
      key: 'smtpHost',
      label: 'SMTP host',
      type: 'text',
      required: true,
      placeholder: '127.0.0.1',
      default: '127.0.0.1'
    },
    {
      key: 'smtpPort',
      label: 'SMTP port',
      type: 'number',
      required: true,
      placeholder: '3025',
      default: '3025'
    },
    { key: 'smtpSecure', label: 'SMTP implicit TLS', type: 'boolean', required: false }
  ],
  accountFields: [
    {
      key: 'email',
      label: 'Email address',
      type: 'text',
      required: true,
      placeholder: 'user@example.com'
    },
    {
      key: 'username',
      label: 'Login username',
      type: 'text',
      required: false,
      help: 'Defaults to the email address'
    },
    { key: 'password', label: 'Password', type: 'password', required: true },
    { key: 'displayName', label: 'Display name', type: 'text', required: false }
  ]
}

function imapConfig(ctx: ProvisionContext): ImapConfig {
  return {
    host: str(ctx.config, 'imapHost'),
    port: num(ctx.config, 'imapPort', 143),
    secure: bool(ctx.config, 'imapSecure')
  }
}

function smtpConfig(ctx: ProvisionContext): SmtpConfig {
  return {
    host: str(ctx.config, 'smtpHost'),
    port: num(ctx.config, 'smtpPort', 25),
    secure: bool(ctx.config, 'smtpSecure')
  }
}

export const genericImapProvider: MailProvider = {
  descriptor,
  async validate(ctx: ProvisionContext): Promise<void> {
    if (!str(ctx.config, 'imapHost') || !str(ctx.config, 'smtpHost')) {
      throw new Error('IMAP and SMTP hosts are required')
    }
  },
  async createAccount(
    ctx: ProvisionContext,
    spec: ProvisionAccountSpec
  ): Promise<ProvisionedAccount> {
    const email = str(spec, 'email')
    const username = str(spec, 'username') || email
    const password = str(spec, 'password')
    if (!email || !password) throw new Error('email and password are required')

    const imap = imapConfig(ctx)
    const smtp = smtpConfig(ctx)

    // Authenticating registers/verifies the mailbox. On auto-provisioning
    // servers this creates the account; otherwise it confirms it exists.
    await imapVerify({ config: imap, user: username, pass: password })

    return {
      email,
      importable: {
        displayName: str(spec, 'displayName') || email,
        email,
        username,
        password,
        providerKind: 'generic-imap',
        imap,
        smtp
      }
    }
  }
}
