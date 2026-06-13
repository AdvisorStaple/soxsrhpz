import { ConfidentialClientApplication } from '@azure/msal-node'
import { Client } from '@microsoft/microsoft-graph-client'
import type { MailProvider, ProvisionContext, ProvisionedAccount } from './types'
import { str } from './types'
import type { ProviderDescriptor, ProvisionAccountSpec } from '../../shared/types'

const descriptor: ProviderDescriptor = {
  kind: 'microsoft-graph',
  name: 'Microsoft 365 / Entra ID (Graph)',
  description:
    'Create and manage users in YOUR OWN Microsoft 365 tenant via the official Microsoft ' +
    'Graph API. Requires an app registration with the User.ReadWrite.All application ' +
    'permission granted admin consent.',
  configFields: [
    { key: 'tenantId', label: 'Tenant ID', type: 'text', required: true },
    { key: 'clientId', label: 'Application (client) ID', type: 'text', required: true },
    { key: 'clientSecret', label: 'Client secret', type: 'password', required: true }
  ],
  accountFields: [
    {
      key: 'userPrincipalName',
      label: 'User principal name (email)',
      type: 'text',
      required: true,
      placeholder: 'user@yourtenant.onmicrosoft.com'
    },
    { key: 'displayName', label: 'Display name', type: 'text', required: true },
    { key: 'mailNickname', label: 'Mail nickname', type: 'text', required: true },
    { key: 'password', label: 'Initial password', type: 'password', required: true }
  ]
}

async function graphClient(ctx: ProvisionContext): Promise<Client> {
  const tenantId = str(ctx.config, 'tenantId')
  const clientId = str(ctx.config, 'clientId')
  const clientSecret = str(ctx.config, 'clientSecret')
  const cca = new ConfidentialClientApplication({
    auth: {
      clientId,
      authority: `https://login.microsoftonline.com/${tenantId}`,
      clientSecret
    }
  })
  const token = await cca.acquireTokenByClientCredential({
    scopes: ['https://graph.microsoft.com/.default']
  })
  if (!token?.accessToken) throw new Error('Failed to acquire Microsoft Graph token')
  const accessToken = token.accessToken
  return Client.init({ authProvider: (done) => done(null, accessToken) })
}

export const microsoftGraphProvider: MailProvider = {
  descriptor,
  async validate(ctx: ProvisionContext): Promise<void> {
    const client = await graphClient(ctx)
    await client.api('/users').top(1).get()
  },
  async createAccount(
    ctx: ProvisionContext,
    spec: ProvisionAccountSpec
  ): Promise<ProvisionedAccount> {
    const client = await graphClient(ctx)
    const upn = str(spec, 'userPrincipalName')
    await client.api('/users').post({
      accountEnabled: true,
      displayName: str(spec, 'displayName'),
      mailNickname: str(spec, 'mailNickname'),
      userPrincipalName: upn,
      passwordProfile: {
        forceChangePasswordNextSignIn: true,
        password: str(spec, 'password')
      }
    })
    return {
      email: upn,
      importable: {
        displayName: str(spec, 'displayName') || upn,
        email: upn,
        username: upn,
        password: str(spec, 'password'),
        providerKind: 'microsoft-graph',
        imap: { host: 'outlook.office365.com', port: 993, secure: true },
        smtp: { host: 'smtp.office365.com', port: 587, secure: false }
      }
    }
  },
  async suspendUser(ctx: ProvisionContext, email: string): Promise<void> {
    const client = await graphClient(ctx)
    await client.api(`/users/${email}`).patch({ accountEnabled: false })
  },
  async deleteUser(ctx: ProvisionContext, email: string): Promise<void> {
    const client = await graphClient(ctx)
    await client.api(`/users/${email}`).delete()
  }
}
