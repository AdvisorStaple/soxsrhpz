import { useEffect, useState } from 'react'
import type {
  AddAccountInput,
  BatchImportRequest,
  GroupInfo,
  MailAccount,
  SendMailInput
} from '../../../shared/types'
import { api, call } from '../api'
import { AddAccountModal } from './AddAccountModal'
import { ComposeModal } from './ComposeModal'
import { ImportModal } from './ImportModal'
import { PROVIDER_LABELS } from '../presets'
import { useI18n } from '../i18n'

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
  const { t } = useI18n()
  const [showAdd, setShowAdd] = useState(false)
  const [showImport, setShowImport] = useState(false)
  const [composeFor, setComposeFor] = useState<MailAccount | null>(null)
  const [testing, setTesting] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [groups, setGroups] = useState<GroupInfo[]>([])
  const [filterGroup, setFilterGroup] = useState<string>('')
  const [searchText, setSearchText] = useState('')

  useEffect(() => {
    call(api.groups.list())
      .then(setGroups)
      .catch(() => {})
  }, [accounts])

  const filteredAccounts = accounts.filter((a) => {
    if (filterGroup && a.group !== filterGroup) return false
    if (searchText) {
      const q = searchText.toLowerCase()
      return (
        a.email.toLowerCase().includes(q) ||
        a.displayName.toLowerCase().includes(q) ||
        (a.group ?? '').toLowerCase().includes(q)
      )
    }
    return true
  })

  const toggleSelect = (id: string): void => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleSelectAll = (): void => {
    if (selected.size === filteredAccounts.length) {
      setSelected(new Set())
    } else {
      setSelected(new Set(filteredAccounts.map((a) => a.id)))
    }
  }

  const addAccount = async (input: AddAccountInput): Promise<void> => {
    try {
      await call(api.accounts.add(input))
      setShowAdd(false)
      await reload()
      notify(t('added', { email: input.email }), 'success')
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error')
    }
  }

  const handleImport = async (req: BatchImportRequest): Promise<void> => {
    try {
      const result = await call(api.accounts.batchImport(req))
      setShowImport(false)
      await reload()
      notify(t('importSuccess', { success: result.success, total: result.total }), 'success')
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error')
    }
  }

  const test = async (a: MailAccount): Promise<void> => {
    setTesting(a.id)
    try {
      const res = await call(api.mail.test(a.id))
      const parts = [
        res.imapOk ? t('imapOk') : `${t('imapFail')}${res.imapError ? ` (${res.imapError})` : ''}`,
        res.smtpOk ? t('smtpOk') : `${t('smtpFail')}${res.smtpError ? ` (${res.smtpError})` : ''}`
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
      notify(t('messageSent'), 'success')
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
    if (!confirm(t('removeConfirm', { email: a.email }))) return
    try {
      await call(api.accounts.remove(a.id))
      await reload()
      notify(t('removed', { email: a.email }), 'info')
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error')
    }
  }

  const batchDelete = async (): Promise<void> => {
    if (selected.size === 0) return
    if (!confirm(`确认删除 ${selected.size} 个邮箱？`)) return
    try {
      await call(api.accounts.batchRemove(Array.from(selected)))
      setSelected(new Set())
      await reload()
      notify(`已删除 ${selected.size} 个邮箱`, 'success')
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error')
    }
  }

  const batchSetGroup = async (): Promise<void> => {
    if (selected.size === 0) return
    const groupName = prompt('输入分组名称：')
    if (!groupName) return
    try {
      await call(api.groups.set(Array.from(selected), groupName))
      setSelected(new Set())
      await reload()
      notify(`已设置 ${selected.size} 个邮箱到分组 "${groupName}"`, 'success')
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error')
    }
  }

  const exportBackup = async (): Promise<void> => {
    try {
      const data = await call(api.accounts.export())
      const blob = new Blob([data], { type: 'text/plain' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `mailboxes-backup-${new Date().toISOString().slice(0, 10)}.txt`
      a.click()
      URL.revokeObjectURL(url)
      notify('导出成功', 'success')
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error')
    }
  }

  const batchCopy = (): void => {
    if (selected.size === 0) return
    const emails = filteredAccounts
      .filter((a) => selected.has(a.id))
      .map((a) => a.email)
      .join('\n')
    navigator.clipboard.writeText(emails)
    notify(`已复制 ${selected.size} 个邮箱地址`, 'success')
  }

  return (
    <div>
      <h1 className="page-title">{t('mailboxesTitle')}</h1>
      <p className="page-sub">{t('mailboxesSub')}</p>

      <div className="toolbar">
        <button className="primary" onClick={() => setShowImport(true)}>
          {t('importMailbox')}
        </button>
        <button onClick={() => setShowAdd(true)}>{t('addMailbox')}</button>
        <button onClick={exportBackup}>{t('exportBackup')}</button>
        {selected.size > 0 && (
          <>
            <button onClick={batchCopy}>{t('batchCopy')}</button>
            <button onClick={batchSetGroup}>{t('batchSetGroup')}</button>
            <button className="danger" onClick={batchDelete}>
              {t('batchDelete')} ({selected.size})
            </button>
          </>
        )}
        <button onClick={reload}>{t('refresh')}</button>
      </div>

      {/* Group filter + Search */}
      <div className="toolbar">
        <select
          value={filterGroup}
          onChange={(e) => setFilterGroup(e.target.value)}
          style={{ width: 160 }}
        >
          <option value="">
            {t('all')} ({accounts.length})
          </option>
          {groups.map((g) => (
            <option key={g.name} value={g.name}>
              {g.name} ({g.count})
            </option>
          ))}
        </select>
        <input
          style={{ flex: 1, maxWidth: 300 }}
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          placeholder={t('search') + '...'}
        />
        <span style={{ color: 'var(--muted)', fontSize: 12 }}>
          {t('mailboxCount', { count: filteredAccounts.length })}
        </span>
      </div>

      {filteredAccounts.length === 0 ? (
        <div className="empty">{t('noMailboxes')}</div>
      ) : (
        <table>
          <thead>
            <tr>
              <th style={{ width: 36 }}>
                <input
                  type="checkbox"
                  style={{ width: 'auto' }}
                  checked={selected.size === filteredAccounts.length && filteredAccounts.length > 0}
                  onChange={toggleSelectAll}
                />
              </th>
              <th>{t('email')}</th>
              <th>{t('group')}</th>
              <th>{t('provider')}</th>
              <th>{t('status')}</th>
              <th>{t('actions')}</th>
            </tr>
          </thead>
          <tbody>
            {filteredAccounts.map((a) => (
              <tr key={a.id}>
                <td>
                  <input
                    type="checkbox"
                    style={{ width: 'auto' }}
                    checked={selected.has(a.id)}
                    onChange={() => toggleSelect(a.id)}
                  />
                </td>
                <td>
                  <div>
                    <strong>{a.displayName}</strong>
                  </div>
                  <div className="page-sub" style={{ margin: 0 }}>
                    {a.email}
                  </div>
                </td>
                <td>
                  <span className="badge provider" style={{ fontSize: 11 }}>
                    {a.group || t('defaultGroup')}
                  </span>
                </td>
                <td>
                  <span className="badge provider">
                    {PROVIDER_LABELS[a.providerKind]}
                    {a.authType === 'oauth' ? ' (OAuth)' : ''}
                  </span>
                </td>
                <td>
                  <span className={`badge ${a.status}`}>
                    {a.status === 'active' ? t('active') : t('suspended')}
                  </span>
                </td>
                <td>
                  <div className="row-actions">
                    <button className="small" disabled={testing === a.id} onClick={() => test(a)}>
                      {testing === a.id ? t('testing') : t('test')}
                    </button>
                    <button className="small" onClick={() => openInbox(a)}>
                      {t('inbox')}
                    </button>
                    <button className="small" onClick={() => setComposeFor(a)}>
                      {t('send')}
                    </button>
                    {a.status === 'active' ? (
                      <button className="small" onClick={() => setStatus(a, 'suspended')}>
                        {t('suspend')}
                      </button>
                    ) : (
                      <button className="small" onClick={() => setStatus(a, 'active')}>
                        {t('resume')}
                      </button>
                    )}
                    <button className="small danger" onClick={() => remove(a)}>
                      {t('remove')}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {showAdd && <AddAccountModal onClose={() => setShowAdd(false)} onSave={addAccount} />}
      {showImport && <ImportModal onClose={() => setShowImport(false)} onImport={handleImport} />}
      {composeFor && (
        <ComposeModal account={composeFor} onClose={() => setComposeFor(null)} onSend={send} />
      )}
    </div>
  )
}
