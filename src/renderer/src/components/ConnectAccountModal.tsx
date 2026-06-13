import { useMemo, useState } from 'react'
import type { ConnectorDescriptor, ConnectRequest } from '../../../shared/identity'

export function ConnectAccountModal({
  connectors,
  onClose,
  onConnect,
  busy
}: {
  connectors: ConnectorDescriptor[]
  onClose: () => void
  onConnect: (req: ConnectRequest) => Promise<void>
  busy: boolean
}): React.JSX.Element {
  const [kind, setKind] = useState<string>(connectors[0]?.kind ?? 'google')
  const [config, setConfig] = useState<Record<string, string>>({})
  const [token, setToken] = useState('')
  const [label, setLabel] = useState('')

  const connector = useMemo(() => connectors.find((c) => c.kind === kind), [connectors, kind])

  const setField = (key: string, value: string): void => setConfig((c) => ({ ...c, [key]: value }))

  const submit = async (): Promise<void> => {
    if (!connector) return
    const cfg: Record<string, string> = {}
    for (const f of connector.configFields) {
      const v = config[f.key] ?? f.default ?? ''
      if (v !== '') cfg[f.key] = v
    }
    const req: ConnectRequest = {
      connector: connector.kind,
      config: cfg,
      token: connector.authMethod === 'token' ? token : undefined,
      label: label || undefined
    }
    await onConnect(req)
  }

  const isToken = connector?.authMethod === 'token'

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>Connect account</h3>

        <div className="field">
          <label>Service connector</label>
          <select
            value={kind}
            onChange={(e) => {
              setKind(e.target.value)
              setConfig({})
              setToken('')
            }}
          >
            {connectors.map((c) => (
              <option key={c.kind} value={c.kind}>
                {c.name}
              </option>
            ))}
          </select>
          {connector && <div className="field-help">{connector.description}</div>}
        </div>

        {connector && (
          <>
            <div className="grid-2">
              {connector.configFields.map((f) => (
                <div className="field" key={f.key}>
                  <label>
                    {f.label}
                    {f.required ? ' *' : ''}
                  </label>
                  <input
                    type={
                      f.type === 'password' ? 'password' : f.type === 'number' ? 'number' : 'text'
                    }
                    placeholder={f.placeholder}
                    value={config[f.key] ?? f.default ?? ''}
                    onChange={(e) => setField(f.key, e.target.value)}
                  />
                  {f.help && <div className="field-help">{f.help}</div>}
                </div>
              ))}
            </div>

            {isToken && (
              <div className="field">
                <label>Token / API key *</label>
                <input
                  type="password"
                  value={token}
                  placeholder="Paste the existing token to import"
                  onChange={(e) => setToken(e.target.value)}
                />
              </div>
            )}

            <div className="field">
              <label>Label (optional)</label>
              <input
                type="text"
                value={label}
                placeholder="Defaults to the account's email/login"
                onChange={(e) => setLabel(e.target.value)}
              />
            </div>

            <div className="notice">
              {isToken
                ? 'The token is validated against the profile endpoint and stored encrypted. No interactive login.'
                : 'A secure browser window opens for official OAuth consent. Tokens are stored encrypted; refresh tokens enable silent liveness checks.'}
            </div>
          </>
        )}

        <div className="modal-actions">
          <button onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="primary" onClick={submit} disabled={busy}>
            {busy ? 'Connecting…' : isToken ? 'Import & verify' : 'Sign in'}
          </button>
        </div>
      </div>
    </div>
  )
}
