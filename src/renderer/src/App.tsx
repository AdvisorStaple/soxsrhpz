import { useCallback, useEffect, useState } from 'react'
import type { MailAccount } from '../../shared/types'
import { api, call } from './api'
import { AccountsView } from './components/AccountsView'
import { ProvisionView } from './components/ProvisionView'
import { InboxView } from './components/InboxView'
import { IdentityView } from './components/IdentityView'
import { Toast, type ToastState } from './components/Toast'

type Tab = 'vault' | 'accounts' | 'provision' | 'inbox'

function App(): React.JSX.Element {
  const [tab, setTab] = useState<Tab>('vault')
  const [accounts, setAccounts] = useState<MailAccount[]>([])
  const [inboxAccount, setInboxAccount] = useState<MailAccount | null>(null)
  const [toast, setToast] = useState<ToastState | null>(null)

  const notify = useCallback((message: string, kind: ToastState['kind']): void => {
    setToast({ message, kind })
  }, [])

  const reload = useCallback(async (): Promise<void> => {
    try {
      setAccounts(await call(api.accounts.list()))
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error')
    }
  }, [notify])

  useEffect(() => {
    let active = true
    call(api.accounts.list())
      .then((list) => {
        if (active) setAccounts(list)
      })
      .catch((err) => {
        if (active) notify(err instanceof Error ? err.message : String(err), 'error')
      })
    return () => {
      active = false
    }
  }, [notify])

  const openInbox = (a: MailAccount): void => {
    setInboxAccount(a)
    setTab('inbox')
  }

  return (
    <div className="app">
      <div className="sidebar">
        <div className="brand">
          🔐 Account Manager
          <small>compliant edition</small>
        </div>
        <div
          className={`nav-item ${tab === 'vault' ? 'active' : ''}`}
          onClick={() => setTab('vault')}
        >
          Account vault
        </div>
        <div
          className={`nav-item ${tab === 'accounts' ? 'active' : ''}`}
          onClick={() => setTab('accounts')}
        >
          Mailboxes
        </div>
        <div
          className={`nav-item ${tab === 'provision' ? 'active' : ''}`}
          onClick={() => setTab('provision')}
        >
          Provision
        </div>
        <div
          className={`nav-item ${tab === 'inbox' ? 'active' : ''}`}
          onClick={() => inboxAccount && setTab('inbox')}
          style={{ opacity: inboxAccount ? 1 : 0.5 }}
        >
          Inbox
        </div>
        <div className="sidebar-footer">
          {accounts.length} mailbox(es) managed.
          <br />
          Credentials encrypted at rest.
        </div>
      </div>

      <div className="main">
        {tab === 'vault' && <IdentityView notify={notify} />}
        {tab === 'accounts' && (
          <AccountsView accounts={accounts} reload={reload} notify={notify} openInbox={openInbox} />
        )}
        {tab === 'provision' && <ProvisionView notify={notify} onProvisioned={reload} />}
        {tab === 'inbox' &&
          (inboxAccount ? (
            <InboxView account={inboxAccount} notify={notify} />
          ) : (
            <div className="empty">Open a mailbox from the Mailboxes tab.</div>
          ))}
      </div>

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}

export default App
