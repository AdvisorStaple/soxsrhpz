import type { ConnectorDescriptor, ConnectorKind } from '../../../shared/identity'
import type { AccountConnector } from './types'
import { googleConnector } from './google'
import { githubConnector } from './github'
import { microsoftConnector } from './microsoft'
import { amazonConnector } from './amazon'
import { genericOAuthConnector } from './genericOAuth'
import { genericTokenConnector } from './genericToken'

const connectors: Record<ConnectorKind, AccountConnector> = {
  google: googleConnector,
  github: githubConnector,
  microsoft: microsoftConnector,
  amazon: amazonConnector,
  'generic-oauth2': genericOAuthConnector,
  'generic-token': genericTokenConnector
}

export function getConnector(kind: ConnectorKind): AccountConnector {
  const c = connectors[kind]
  if (!c) throw new Error(`Unknown connector: ${kind}`)
  return c
}

export function listConnectorDescriptors(): ConnectorDescriptor[] {
  return Object.values(connectors).map((c) => c.descriptor)
}
