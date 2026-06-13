import { ipcMain, IpcMainInvokeEvent } from 'electron'
import type {
  ConnectRequest,
  ConnectorDescriptor,
  IdentityAccount,
  IdentityProgressEvent,
  IdentityStatus,
  LivenessCheckRequest,
  LivenessResult
} from '../../shared/identity'
import type { IpcResult } from '../../shared/types'
import { IdentityVault, type TokenBundle } from './vault'
import { getConnector, listConnectorDescriptors } from './connectors/registry'
import { runAuthCodeFlow, refreshAccessToken } from './oauth'
import { runBatch } from '../concurrency'

export const ICH = {
  connectors: 'identity:connectors',
  list: 'identity:list',
  connect: 'identity:connect',
  check: 'identity:check',
  remove: 'identity:remove',
  progress: 'identity:progress'
} as const

async function wrap<T>(fn: () => Promise<T> | T): Promise<IpcResult<T>> {
  try {
    return { ok: true, data: await fn() }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

/**
 * Probe one identity's liveness, refreshing the access token first when it is
 * expired and a refresh token is available. Returns the resulting status.
 */
async function probeIdentity(vault: IdentityVault, id: string): Promise<IdentityStatus> {
  const account = vault.get(id)
  if (!account) throw new Error('Identity not found')
  const connector = getConnector(account.connector)
  // Connector config (client id/secret, URLs for generic connectors) is stored
  // in the account meta at connect time, so liveness/refresh can rebuild it.
  const tokens = vault.getTokens(id)
  if (!tokens) {
    vault.setStatus(id, 'reauth', 'No stored token')
    return 'reauth'
  }

  // Token connectors: probe directly with the imported token.
  if (!connector.oauth) {
    try {
      const probeCtx = { config: account.meta || {}, token: tokens.token }
      await connector.probe(tokens.token || '', probeCtx)
      vault.setStatus(id, 'alive')
      return 'alive'
    } catch (err) {
      vault.setStatus(id, 'expired', err instanceof Error ? err.message : String(err))
      return 'expired'
    }
  }

  // OAuth connectors: refresh if expired, then probe.
  let accessToken = tokens.accessToken || ''
  const spec = connector.oauth({ config: account.meta || {} })
  const expired = account.expiresAt !== undefined && account.expiresAt <= Date.now() + 30_000
  if (expired && tokens.refreshToken && connector.descriptor.capabilities.refresh) {
    try {
      const next = await refreshAccessToken(spec, tokens.refreshToken)
      const merged: TokenBundle = {
        accessToken: next.accessToken,
        refreshToken: next.refreshToken,
        idToken: next.idToken || tokens.idToken
      }
      vault.updateTokens(id, merged, next.expiresAt)
      accessToken = next.accessToken
    } catch (err) {
      vault.setStatus(id, 'reauth', `Refresh failed: ${err instanceof Error ? err.message : err}`)
      return 'reauth'
    }
  }

  try {
    await connector.probe(accessToken, { config: account.meta || {} })
    vault.setStatus(id, 'alive')
    return 'alive'
  } catch (err) {
    // A failed probe on an OAuth account usually means the grant was revoked.
    vault.setStatus(id, 'reauth', err instanceof Error ? err.message : String(err))
    return 'reauth'
  }
}

export function registerIdentityIpc(vault: IdentityVault): void {
  ipcMain.handle(ICH.connectors, () =>
    wrap<ConnectorDescriptor[]>(() => listConnectorDescriptors())
  )

  ipcMain.handle(ICH.list, () => wrap<IdentityAccount[]>(() => vault.list()))

  ipcMain.handle(ICH.connect, (_e, req: ConnectRequest) =>
    wrap<IdentityAccount>(async () => {
      const connector = getConnector(req.connector)
      const ctx = { config: req.config, token: req.token }

      if (connector.oauth) {
        const spec = connector.oauth(ctx)
        const tokenSet = await runAuthCodeFlow(spec)
        const profile = await connector.probe(tokenSet.accessToken, ctx)
        return vault.upsert({
          connector: req.connector,
          accountKey: profile.accountKey,
          label: req.label || profile.label,
          scopes: tokenSet.scopes || spec.scopes,
          expiresAt: tokenSet.expiresAt,
          // Persist the connector config so future liveness/refresh can rebuild
          // endpoints (esp. for generic connectors). Combined with profile meta.
          meta: { ...req.config, ...(profile.meta || {}) },
          tokens: {
            accessToken: tokenSet.accessToken,
            refreshToken: tokenSet.refreshToken,
            idToken: tokenSet.idToken
          }
        })
      }

      // Token connector: validate the imported token by probing.
      if (!req.token) throw new Error('A token is required for this connector')
      const profile = await connector.probe(req.token, ctx)
      return vault.upsert({
        connector: req.connector,
        accountKey: profile.accountKey,
        label: req.label || profile.label,
        meta: { ...req.config, ...(profile.meta || {}) },
        tokens: { token: req.token }
      })
    })
  )

  ipcMain.handle(ICH.check, (event: IpcMainInvokeEvent, req: LivenessCheckRequest) =>
    wrap<LivenessResult[]>(async () => {
      const ids = req.ids.length ? req.ids : vault.list().map((a) => a.id)
      let alive = 0
      const results = await runBatch(
        ids,
        req.concurrency,
        async (id): Promise<LivenessResult> => {
          const status = await probeIdentity(vault, id)
          if (status === 'alive') alive++
          const acc = vault.get(id)
          return {
            id,
            accountKey: acc?.accountKey ?? '',
            status,
            error: acc?.lastError,
            checkedAt: Date.now()
          }
        },
        (p) => {
          const payload: IdentityProgressEvent = {
            jobId: p.jobId,
            total: p.total,
            completed: p.completed,
            alive,
            failed: p.completed - alive,
            done: p.done,
            lastResult: p.lastResult?.value
          }
          event.sender.send(ICH.progress, payload)
        }
      )
      return results.map((r, i) =>
        r.ok && r.value
          ? r.value
          : {
              id: ids[i],
              accountKey: '',
              status: 'error' as IdentityStatus,
              error: r.error,
              checkedAt: Date.now()
            }
      )
    })
  )

  ipcMain.handle(ICH.remove, (_e, id: string) => wrap<boolean>(() => vault.remove(id)))
}
