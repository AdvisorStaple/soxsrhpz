import { useEffect, useMemo, useState } from 'react'
import type {
  JobProgressEvent,
  ProviderDescriptor,
  ProviderKind,
  ProvisionItemResult,
  ProvisionRequest
} from '../../../shared/types'
import { api, call } from '../api'

type FieldValue = string | boolean

export function ProvisionView({
  notify,
  onProvisioned
}: {
  notify: (msg: string, kind: 'info' | 'success' | 'error') => void
  onProvisioned: () => Promise<void>
}): React.JSX.Element {
  const [providers, setProviders] = useState<ProviderDescriptor[]>([])
  const [kind, setKind] = useState<ProviderKind>('generic-imap')
  const [config, setConfig] = useState<Record<string, FieldValue>>({})
  const [rows, setRows] = useState<Record<string, FieldValue>[]>([{}])
  const [concurrency, setConcurrency] = useState(3)
  const [importToStore, setImportToStore] = useState(true)
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState<JobProgressEvent | null>(null)
  const [results, setResults] = useState<ProvisionItemResult[] | null>(null)

  useEffect(() => {
    call(api.provision.providers())
      .then((ps) => {
        setProviders(ps)
        const current = ps.find((p) => p.kind === kind)
        if (current) {
          const defaults: Record<string, FieldValue> = {}
          for (const f of current.configFields) {
            if (f.default !== undefined) defaults[f.key] = f.default
          }
          setConfig((prev) => {
            const hasValues = Object.keys(prev).length > 0
            return hasValues ? prev : defaults
          })
        }
      })
      .catch((e) => notify(String(e), 'error'))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on mount
  }, [notify])

  const provider = useMemo(() => providers.find((p) => p.kind === kind), [providers, kind])

  useEffect(() => {
    const unsub = api.provision.onProgress((e) => setProgress(e))
    return unsub
  }, [])

  const setConfigField = (key: string, value: FieldValue): void =>
    setConfig((c) => ({ ...c, [key]: value }))

  const setRowField = (i: number, key: string, value: FieldValue): void =>
    setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, [key]: value } : r)))

  const addRow = (): void => setRows((rs) => [...rs, {}])
  const removeRow = (i: number): void => setRows((rs) => rs.filter((_, idx) => idx !== i))

  const run = async (): Promise<void> => {
    if (!provider) return
    setRunning(true)
    setResults(null)
    setProgress(null)
    try {
      const mergedConfig: Record<string, string | number | boolean> = {}
      for (const f of provider.configFields) {
        const v = config[f.key] ?? f.default ?? ''
        if (v !== '') mergedConfig[f.key] = v
      }
      const req: ProvisionRequest = {
        providerKind: kind,
        config: mergedConfig,
        accounts: rows as Record<string, string | number | boolean>[],
        concurrency,
        importToStore
      }
      const res = await call(api.provision.run(req))
      setResults(res)
      const ok = res.filter((r) => r.ok).length
      notify(`Provisioned ${ok}/${res.length} mailbox(es)`, ok === res.length ? 'success' : 'error')
      if (ok > 0) await onProvisioned()
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error')
    } finally {
      setRunning(false)
    }
  }

  return (
    <div>
      <h1 className="page-title">Provision mailboxes</h1>
      <p className="page-sub">
        Create new mailboxes in bulk using official, authorized provider APIs. Supports concurrent
        creation.
      </p>

      <div className="notice">
        Only use this against domains/tenants/servers you own or administer. Google Workspace and
        Microsoft 365 require your own admin credentials (service account / app registration). The
        generic provider targets self-hosted or test servers (e.g. GreenMail).
      </div>

      <div className="field">
        <label>Provider</label>
        <select
          value={kind}
          onChange={(e) => {
            const next = e.target.value as ProviderKind
            setKind(next)
            const nextProvider = providers.find((p) => p.kind === next)
            const defaults: Record<string, FieldValue> = {}
            for (const f of nextProvider?.configFields ?? []) {
              if (f.default !== undefined) defaults[f.key] = f.default
            }
            setConfig(defaults)
            setRows([{}])
            setResults(null)
          }}
        >
          {providers.map((p) => (
            <option key={p.kind} value={p.kind}>
              {p.name}
            </option>
          ))}
        </select>
        {provider && <div className="field-help">{provider.description}</div>}
      </div>

      {provider && (
        <>
          <h3>Provider configuration</h3>
          <div className="grid-2">
            {provider.configFields.map((f) => (
              <div className="field" key={f.key}>
                <label>
                  {f.label}
                  {f.required ? ' *' : ''}
                </label>
                {f.type === 'boolean' ? (
                  <div className="checkbox">
                    <input
                      type="checkbox"
                      checked={Boolean(config[f.key])}
                      onChange={(e) => setConfigField(f.key, e.target.checked)}
                    />
                    <span className="field-help" style={{ margin: 0 }}>
                      {f.help}
                    </span>
                  </div>
                ) : (
                  <input
                    type={f.type === 'password' ? 'password' : 'text'}
                    placeholder={f.placeholder}
                    value={String(config[f.key] ?? f.default ?? '')}
                    onChange={(e) => setConfigField(f.key, e.target.value)}
                  />
                )}
                {f.type !== 'boolean' && f.help && <div className="field-help">{f.help}</div>}
              </div>
            ))}
          </div>

          <h3>Mailboxes to create</h3>
          {rows.map((row, i) => (
            <div
              key={i}
              style={{
                marginBottom: 14,
                paddingBottom: 8,
                borderBottom: '1px solid var(--border)'
              }}
            >
              <div className="grid-2">
                {provider.accountFields.map((f) => (
                  <div className="field" key={f.key}>
                    <label>
                      {f.label}
                      {f.required ? ' *' : ''}
                    </label>
                    <input
                      type={f.type === 'password' ? 'password' : 'text'}
                      placeholder={f.placeholder}
                      value={String(row[f.key] ?? '')}
                      onChange={(e) => setRowField(i, f.key, e.target.value)}
                    />
                  </div>
                ))}
              </div>
              {rows.length > 1 && (
                <button className="small danger" onClick={() => removeRow(i)}>
                  Remove this mailbox
                </button>
              )}
            </div>
          ))}
          <button className="small" onClick={addRow}>
            + Add another mailbox
          </button>

          <div className="grid-2" style={{ marginTop: 16 }}>
            <div className="field">
              <label>Concurrency</label>
              <input
                type="number"
                min={1}
                max={20}
                value={concurrency}
                onChange={(e) => setConcurrency(Number(e.target.value))}
              />
            </div>
            <div className="field checkbox" style={{ alignSelf: 'end' }}>
              <input
                type="checkbox"
                checked={importToStore}
                onChange={(e) => setImportToStore(e.target.checked)}
              />
              <label style={{ margin: 0 }}>Import created mailboxes into management</label>
            </div>
          </div>

          <div className="toolbar">
            <button className="primary" onClick={run} disabled={running}>
              {running ? 'Provisioning…' : `Create ${rows.length} mailbox(es)`}
            </button>
          </div>

          {progress && (
            <div className="provision-results">
              <div>
                {progress.completed}/{progress.total} completed · {progress.succeeded} ok ·{' '}
                {progress.failed} failed
              </div>
              <div className="progress-bar">
                <div
                  style={{
                    width: `${progress.total ? (progress.completed / progress.total) * 100 : 0}%`
                  }}
                />
              </div>
            </div>
          )}

          {results && (
            <div className="provision-results">
              <h3 style={{ marginTop: 0 }}>Results</h3>
              {results.map((r, i) => (
                <div key={i} className={`result-line ${r.ok ? 'ok' : 'fail'}`}>
                  {r.ok ? '✓' : '✗'} {r.email || `#${r.index}`}
                  {r.error ? ` — ${r.error}` : r.importedAccountId ? ' — imported' : ' — created'}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
