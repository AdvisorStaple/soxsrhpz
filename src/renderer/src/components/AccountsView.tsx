import { useState } from 'react'
import type { AddAccountInput, MailAccount, SendMailInput } from '../../../shared/types'
import { api, call } from '../api'
import { AddAccountModal } from './AddAccountModal'
import { ComposeModal } from './ComposeModal'
import { PROVIDER_LABELS } from '../presets'

export function AccountsView({
  accounts,
  reload,
  notify,
  openInbox
}: {
  accounts: MailAccount[]
  reload: () => Promise<void>
  notify: (msg: string, kind: 'info' | 'success' | 'error') => void
  openInbox: (a: MailAccount) => void
}): React.JSX.Element {
  const [showAdd, setShowAdd] = useState(false)
  const [composeFor, setComposeFor] = useState<MailAccount | null>(null)
  const [testing, setTesting] = useState<string | null>(null)

  const addAccount = async (input: AddAccountInput): Promise<void> => {
    try {
      await call(api.accounts.add(input))
      setShowAdd(false)
      await reload()
      notify(`Added ${input.email}`, 'success')
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error')
    }
  }

  const test = async (a: MailAccount): Promise<void> => {
    setTesting(a.id)
    try {
      const res = await call(api.mail.test(a.id))
      const parts = [
        `IMAP: ${res.imapOk ? 'OK' : 'FAIL'}${res.imapError ? ` (${res.imapError})` : ''}`,
        `SMTP: ${res.smtpOk ? 'OK' : 'FAIL'}${res.smtpError ? ` (${res.smtpError})` : ''}`
      ]
      notify(parts.join(' · '), res.imapOk && res.smtpOk ? 'success' : 'error')
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error')
    } finally {
      setTesting(null)
    }
  }

  const send = async (mail: SendMailInput): Promise<void> => {
    if (!composeFor) return
    try {
      await call(api.mail.send(composeFor.id, mail))
      setComposeFor(null)
      notify('Message sent', 'success')
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error')
    }
  }

  const setStatus = async (a: MailAccount, status: 'active' | 'suspended'): Promise<void> => {
    try {
      await call(api.accounts.setStatus(a.id, status))
      await reload()
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error')
    }
  }

  const remove = async (a: MailAccount): Promise<void> => {
    if (
      !confirm(
        `Remove ${a.email} from local management? (Does not delete the mailbox on the server.)`
      )
    )
      return
    try {
      await call(api.accounts.remove(a.id))
      await reload()
      notify(`Removed ${a.email}`, 'info')
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error')
    }
  }

  return (
    <div>
      <h1 className="page-title">Mailboxes</h1>
      <p className="page-sub">
        Unified management of all your mailboxes — connect, send, receive, and manage their
        lifecycle.
      </p>

      <div className="toolbar">
        <button className="primary" onClick={() => setShowAdd(true)}>
          + Add mailbox
        </button>
        <button onClick={reload}>Refresh</button>
      </div>

      {accounts.length === 0 ? (
        <div className="empty">
          No mailboxes yet. Click “Add mailbox” or provision new ones in the Provision tab.
        </div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Email</th>
              <th>Provider</th>
              <th>Status</th>
              <th>Tags</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((a) => (
              <tr key={a.id}>
                <td>
                  <div>
                    <strong>{a.displayName}</strong>
                  </div>
                  <div className="page-sub" style={{ margin: 0 }}>
                    {a.email}
                  </div>
                </td>
                <td>
                  <span className="badge provider">{PROVIDER_LABELS[a.providerKind]}</span>
                </td>
                <td>
                  <span className={`badge ${a.status}`}>{a.status}</span>
                </td>
                <td>{a.tags.join(', ')}</td>
                <td>
                  <div className="row-actions">
                    <button className="small" disabled={testing === a.id} onClick={() => test(a)}>
                      {testing === a.id ? 'Testing…' : 'Test'}
                    </button>
                    <button className="small" onClick={() => openInbox(a)}>
                      Inbox
                    </button>
                    <button className="small" onClick={() => setComposeFor(a)}>
                      Send
                    </button>
                    {a.status === 'active' ? (
                      <button className="small" onClick={() => setStatus(a, 'suspended')}>
                        Suspend
                      </button>
                    ) : (
                      <button className="small" onClick={() => setStatus(a, 'active')}>
                        Activate
                      </button>
                    )}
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

      {showAdd && <AddAccountModal onClose={() => setShowAdd(false)} onSave={addAccount} />}
      {composeFor && (
        <ComposeModal account={composeFor} onClose={() => setComposeFor(null)} onSend={send} />
      )}
    </div>
  )
}
