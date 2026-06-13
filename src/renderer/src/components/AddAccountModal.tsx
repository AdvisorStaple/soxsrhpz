import { useState } from 'react'
import type { AddAccountInput, ProviderKind } from '../../../shared/types'
import { PRESETS } from '../presets'

export function AddAccountModal({
  onClose,
  onSave
}: {
  onClose: () => void
  onSave: (input: AddAccountInput) => Promise<void>
}): React.JSX.Element {
  const [presetId, setPresetId] = useState('greenmail')
  const preset = PRESETS.find((p) => p.id === presetId) ?? PRESETS[0]

  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [imapHost, setImapHost] = useState(preset.imap.host)
  const [imapPort, setImapPort] = useState(String(preset.imap.port))
  const [imapSecure, setImapSecure] = useState(preset.imap.secure)
  const [smtpHost, setSmtpHost] = useState(preset.smtp.host)
  const [smtpPort, setSmtpPort] = useState(String(preset.smtp.port))
  const [smtpSecure, setSmtpSecure] = useState(preset.smtp.secure)
  const [tags, setTags] = useState('')
  const [saving, setSaving] = useState(false)

  const applyPreset = (id: string): void => {
    setPresetId(id)
    const p = PRESETS.find((x) => x.id === id)
    if (!p) return
    setImapHost(p.imap.host)
    setImapPort(String(p.imap.port))
    setImapSecure(p.imap.secure)
    setSmtpHost(p.smtp.host)
    setSmtpPort(String(p.smtp.port))
    setSmtpSecure(p.smtp.secure)
  }

  const submit = async (): Promise<void> => {
    setSaving(true)
    try {
      await onSave({
        displayName: displayName || email,
        email,
        username: username || email,
        password,
        providerKind: preset.providerKind as ProviderKind,
        imap: { host: imapHost, port: Number(imapPort), secure: imapSecure },
        smtp: { host: smtpHost, port: Number(smtpPort), secure: smtpSecure },
        tags: tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>Add mailbox</h3>

        <div className="field">
          <label>Server preset</label>
          <select value={presetId} onChange={(e) => applyPreset(e.target.value)}>
            {PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div className="grid-2">
          <div className="field">
            <label>Display name</label>
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </div>
          <div className="field">
            <label>Email *</label>
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="user@example.com"
            />
          </div>
        </div>

        <div className="grid-2">
          <div className="field">
            <label>Login username</label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="defaults to email"
            />
          </div>
          <div className="field">
            <label>Password *</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
        </div>

        <div className="grid-2">
          <div className="field">
            <label>IMAP host</label>
            <input value={imapHost} onChange={(e) => setImapHost(e.target.value)} />
          </div>
          <div className="field">
            <label>IMAP port</label>
            <input value={imapPort} onChange={(e) => setImapPort(e.target.value)} />
          </div>
        </div>
        <div className="field checkbox">
          <input
            type="checkbox"
            checked={imapSecure}
            onChange={(e) => setImapSecure(e.target.checked)}
          />
          <label style={{ margin: 0 }}>IMAP implicit TLS (993)</label>
        </div>

        <div className="grid-2">
          <div className="field">
            <label>SMTP host</label>
            <input value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} />
          </div>
          <div className="field">
            <label>SMTP port</label>
            <input value={smtpPort} onChange={(e) => setSmtpPort(e.target.value)} />
          </div>
        </div>
        <div className="field checkbox">
          <input
            type="checkbox"
            checked={smtpSecure}
            onChange={(e) => setSmtpSecure(e.target.checked)}
          />
          <label style={{ margin: 0 }}>SMTP implicit TLS (465)</label>
        </div>

        <div className="field">
          <label>Tags (comma separated)</label>
          <input
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="team-a, test"
          />
        </div>

        <div className="modal-actions">
          <button onClick={onClose}>Cancel</button>
          <button className="primary" disabled={saving || !email || !password} onClick={submit}>
            {saving ? 'Saving…' : 'Add mailbox'}
          </button>
        </div>
      </div>
    </div>
  )
}
