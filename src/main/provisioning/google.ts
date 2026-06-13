import { google, admin_directory_v1 } from 'googleapis'
import type { MailProvider, ProvisionContext, ProvisionedAccount } from './types'
import { str } from './types'
import type { ProviderDescriptor, ProvisionAccountSpec } from '../../shared/types'

const SCOPES = ['https://www.googleapis.com/auth/admin.directory.user']

const descriptor: ProviderDescriptor = {
  kind: 'google-workspace',
  name: 'Google Workspace (Admin SDK)',
  description:
    'Create and manage users in YOUR OWN Google Workspace domain via the official ' +
    'Admin SDK Directory API. Requires a service account with domain-wide delegation ' +
    'authorized for the admin.directory.user scope, plus a super-admin to impersonate.',
  configFields: [
    {
      key: 'serviceAccountJson',
      label: 'Service account key (JSON)',
      type: 'password',
      required: true,
      help: 'Paste the full JSON key of a service account with domain-wide delegation.'
    },
    {
      key: 'adminEmail',
      label: 'Admin email to impersonate',
      type: 'text',
      required: true,
      placeholder: 'admin@yourdomain.com'
    }
  ],
  accountFields: [
    {
      key: 'email',
      label: 'Primary email',
      type: 'text',
      required: true,
      placeholder: 'user@yourdomain.com'
    },
    { key: 'givenName', label: 'First name', type: 'text', required: true },
    { key: 'familyName', label: 'Last name', type: 'text', required: true },
    { key: 'password', label: 'Initial password', type: 'password', required: true }
  ]
}

function directory(ctx: ProvisionContext): admin_directory_v1.Admin {
  const json = str(ctx.config, 'serviceAccountJson')
  const adminEmail = str(ctx.config, 'adminEmail')
  let creds: { client_email?: string; private_key?: string }
  try {
    creds = JSON.parse(json)
  } catch {
    throw new Error('Service account key is not valid JSON')
  }
  if (!creds.client_email || !creds.private_key) {
    throw new Error('Service account key missing client_email / private_key')
  }
  const auth = new google.auth.JWT({
    email: creds.client_email,
    key: creds.private_key,
    scopes: SCOPES,
    subject: adminEmail
  })
  return google.admin({ version: 'directory_v1', auth })
}

export const googleWorkspaceProvider: MailProvider = {
  descriptor,
  async validate(ctx: ProvisionContext): Promise<void> {
    const dir = directory(ctx)
    // A cheap call that exercises the credentials + delegation.
    await dir.users.list({ customer: 'my_customer', maxResults: 1 })
  },
  async createAccount(
    ctx: ProvisionContext,
    spec: ProvisionAccountSpec
  ): Promise<ProvisionedAccount> {
    const dir = directory(ctx)
    const email = str(spec, 'email')
    await dir.users.insert({
      requestBody: {
        primaryEmail: email,
        name: { givenName: str(spec, 'givenName'), familyName: str(spec, 'familyName') },
        password: str(spec, 'password'),
        changePasswordAtNextLogin: true
      }
    })
    return {
      email,
      importable: {
        displayName: `${str(spec, 'givenName')} ${str(spec, 'familyName')}`.trim() || email,
        email,
        username: email,
        password: str(spec, 'password'),
        providerKind: 'google-workspace',
        imap: { host: 'imap.gmail.com', port: 993, secure: true },
        smtp: { host: 'smtp.gmail.com', port: 465, secure: true }
      }
    }
  },
  async suspendUser(ctx: ProvisionContext, email: string): Promise<void> {
    const dir = directory(ctx)
    await dir.users.update({ userKey: email, requestBody: { suspended: true } })
  },
  async deleteUser(ctx: ProvisionContext, email: string): Promise<void> {
    const dir = directory(ctx)
    await dir.users.delete({ userKey: email })
  }
}
