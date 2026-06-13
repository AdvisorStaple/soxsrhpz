import { useCallback, useEffect, useState } from 'react'
import type { MailAccount } from '../../shared/types'
import { api, call } from './api'
import { AccountsView } from './components/AccountsView'
import { ProvisionView } from './components/ProvisionView'
import { InboxView } from './components/InboxView'
import { IdentityView } from './components/IdentityView'
import { VerificationView } from './components/VerificationView'
import { Toast, type ToastState } from './components/Toast'
import { I18nProvider, useI18n } from './i18n'

type Tab = 'accounts' | 'inbox' | 'verification' | 'provision' | 'vault'

function AppContent(): React.JSX.Element {
  const { t, locale, setLocale } = useI18n()
  const [tab, setTab] = useState<Tab>('accounts')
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
          📧 {t('appName')}
          <small>{t('appSubtitle')}</small>
        </div>
        <div
          className={`nav-item ${tab === 'accounts' ? 'active' : ''}`}
          onClick={() => setTab('accounts')}
        >
          {t('navMailboxes')}
        </div>
        <div
          className={`nav-item ${tab === 'inbox' ? 'active' : ''}`}
          onClick={() => inboxAccount && setTab('inbox')}
          style={{ opacity: inboxAccount ? 1 : 0.5 }}
        >
          {t('navInbox')}
        </div>
        <div
          className={`nav-item ${tab === 'verification' ? 'active' : ''}`}
          onClick={() => setTab('verification')}
        >
          {t('navVerification')}
        </div>
        <div
          className={`nav-item ${tab === 'provision' ? 'active' : ''}`}
          onClick={() => setTab('provision')}
        >
          {t('navProvision')}
        </div>
        <div
          className={`nav-item ${tab === 'vault' ? 'active' : ''}`}
          onClick={() => setTab('vault')}
        >
          {t('navVault')}
        </div>
        <div className="sidebar-footer">
          {t('mailboxCount', { count: accounts.length })}
          <br />
          {t('credentialsEncrypted')}
          <div style={{ marginTop: 8 }}>
            <button
              className="small"
              style={{ padding: '3px 8px', fontSize: 11 }}
              onClick={() => setLocale(locale === 'zh-CN' ? 'en-US' : 'zh-CN')}
            >
              {locale === 'zh-CN' ? 'English' : '中文'}
            </button>
          </div>
        </div>
      </div>

      <div className="main">
        {tab === 'accounts' && (
          <AccountsView accounts={accounts} reload={reload} notify={notify} openInbox={openInbox} />
        )}
        {tab === 'inbox' &&
          (inboxAccount ? (
            <InboxView account={inboxAccount} notify={notify} />
          ) : (
            <div className="empty">{t('selectMailbox')}</div>
          ))}
        {tab === 'verification' && <VerificationView accounts={accounts} notify={notify} />}
        {tab === 'provision' && <ProvisionView notify={notify} onProvisioned={reload} />}
        {tab === 'vault' && <IdentityView notify={notify} />}
      </div>

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}

function App(): React.JSX.Element {
  return (
    <I18nProvider>
      <AppContent />
    </I18nProvider>
  )
}

export default App
