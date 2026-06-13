import { useEffect, useState } from 'react'
import type {
  ConnectorDescriptor,
  ConnectRequest,
  IdentityAccount,
  IdentityProgressEvent,
  IdentityStatus
} from '../../../shared/identity'
import { api, call } from '../api'
import { ConnectAccountModal } from './ConnectAccountModal'

const CONNECTOR_LABELS: Record<string, string> = {
  google: 'Google',
  github: 'GitHub',
  microsoft: 'Microsoft',
  amazon: 'Amazon',
  'generic-oauth2': 'OAuth2',
  'generic-token': 'Token'
}

function statusText(s: IdentityStatus): string {
  return {
    unknown: 'unknown',
    alive: 'alive',
    expired: 'expired',
    reauth: 'needs re-auth',
    error: 'error'
  }[s]
}

export function IdentityView({
  notify
}: {
  notify: (msg: string, kind: 'info' | 'success' | 'error') => void
}): React.JSX.Element {
  const [connectors, setConnectors] = useState<ConnectorDescriptor[]>([])
  const [accounts, setAccounts] = useState<IdentityAccount[]>([])
  const [showConnect, setShowConnect] = useState(false)
  const [busy, setBusy] = useState(false)
  const [checking, setChecking] = useState(false)
  const [progress, setProgress] = useState<IdentityProgressEvent | null>(null)
  const [concurrency, setConcurrency] = useState(5)

  const reload = async (): Promise<void> => {
    try {
      setAccounts(await call(api.identity.list()))
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error')
    }
  }

  useEffect(() => {
    call(api.identity.connectors())
      .then(setConnectors)
      .catch((e) => notify(String(e), 'error'))
    call(api.identity.list())
      .then(setAccounts)
      .catch((e) => notify(String(e), 'error'))
    const unsub = api.identity.onProgress((e) => setProgress(e))
    return unsub
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const connect = async (req: ConnectRequest): Promise<void> => {
    setBusy(true)
    try {
      const acc = await call(api.identity.connect(req))
      setShowConnect(false)
      await reload()
      notify(
        `Connected ${acc.label} (${CONNECTOR_LABELS[acc.connector] ?? acc.connector})`,
        'success'
      )
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  const checkLiveness = async (ids: string[]): Promise<void> => {
    if (accounts.length === 0) return
    setChecking(true)
    setProgress(null)
    try {
      const results = await call(api.identity.check({ ids, concurrency }))
      const alive = results.filter((r) => r.status === 'alive').length
      notify(
        `Liveness: ${alive}/${results.length} alive`,
        alive === results.length ? 'success' : 'info'
      )
      await reload()
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error')
    } finally {
      setChecking(false)
    }
  }

  const remove = async (a: IdentityAccount): Promise<void> => {
    if (!confirm(`Remove ${a.label} from the vault? (Does not delete the remote account.)`)) return
    try {
      await call(api.identity.remove(a.id))
      await reload()
      notify(`Removed ${a.label}`, 'info')
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error')
    }
  }

  const pct =
    progress && progress.total ? Math.round((progress.completed / progress.total) * 100) : 0

  return (
    <div>
      <h1 className="page-title">Account vault</h1>
      <p className="page-sub">
        Unified, encrypted vault of accounts you own across services. Sign in via official OAuth
        (quick login / SSO) or import API tokens, then run batch liveness checks.
      </p>

      <div className="notice">
        Compliant by design: this signs in to accounts you own via official OAuth2 / token APIs and
        probes read-only profile endpoints for liveness. It does not automate consumer sign-up or
        bypass anti-abuse controls. Each connector needs your own OAuth app credentials (client
        ID/secret) — see the docs for registration steps.
      </div>

      <div className="toolbar">
        <button className="primary" onClick={() => setShowConnect(true)}>
          + Connect account
        </button>
        <button disabled={checking || accounts.length === 0} onClick={() => checkLiveness([])}>
          {checking ? 'Checking…' : 'Check all liveness'}
        </button>
        <span style={{ color: 'var(--muted)', fontSize: 12 }}>Concurrency</span>
        <input
          type="number"
          min={1}
          max={20}
          value={concurrency}
          onChange={(e) => setConcurrency(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
          style={{ width: 64 }}
        />
        <button onClick={reload}>Refresh</button>
      </div>

      {checking && progress && (
        <div className="provision-results">
          <div>
            {progress.completed}/{progress.total} checked · {progress.alive} alive ·{' '}
            {progress.failed} not alive
          </div>
          <div className="progress-bar">
            <div style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}

      {accounts.length === 0 ? (
        <div className="empty">
          No accounts yet. Click “Connect account” to sign in with Google / GitHub / Microsoft /
          Amazon or import a token.
        </div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Account</th>
              <th>Service</th>
              <th>Status</th>
              <th>Last checked</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((a) => (
              <tr key={a.id}>
                <td>
                  <div>
                    <strong>{a.label}</strong>
                  </div>
                  <div className="page-sub" style={{ margin: 0 }}>
                    {a.accountKey}
                    {a.hasRefreshToken ? ' · refreshable' : ''}
                  </div>
                </td>
                <td>
                  <span className="badge provider">
                    {CONNECTOR_LABELS[a.connector] ?? a.connector}
                  </span>
                </td>
                <td>
                  <span className={`badge ${a.status}`}>{statusText(a.status)}</span>
                  {a.lastError && (
                    <div className="field-help" style={{ maxWidth: 260 }} title={a.lastError}>
                      {a.lastError.slice(0, 60)}
                    </div>
                  )}
                </td>
                <td className="page-sub" style={{ margin: 0 }}>
                  {a.lastCheckedAt ? new Date(a.lastCheckedAt).toLocaleString() : '—'}
                </td>
                <td>
                  <div className="row-actions">
                    <button
                      className="small"
                      disabled={checking}
                      onClick={() => checkLiveness([a.id])}
                    >
                      Check
                    </button>
                    <button className="small danger" onClick={() => remove(a)}>
                      Remove
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {showConnect && (
        <ConnectAccountModal
          connectors={connectors}
          onClose={() => setShowConnect(false)}
          onConnect={connect}
          busy={busy}
        />
      )}
    </div>
  )
}
