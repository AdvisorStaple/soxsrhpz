import { useEffect, useState } from 'react'
import type { MailAccount, VerificationCode } from '../../../shared/types'
import { api, call } from '../api'
import { useI18n } from '../i18n'

export function VerificationView({
  accounts,
  notify
}: {
  accounts: MailAccount[]
  notify: (msg: string, kind: 'info' | 'success' | 'error') => void
}): React.JSX.Element {
  const { t } = useI18n()
  const [searchEmail, setSearchEmail] = useState('')
  const [fetching, setFetching] = useState(false)
  const [currentCode, setCurrentCode] = useState<VerificationCode | null>(null)
  const [codeHistory, setCodeHistory] = useState<VerificationCode[]>([])
  const [batchFetching, setBatchFetching] = useState(false)
  const [apiPort, setApiPort] = useState(18632)

  useEffect(() => {
    call(api.apiPort())
      .then(setApiPort)
      .catch(() => {})
  }, [])

  const oauthAccounts = accounts.filter((a) => a.authType === 'oauth' && a.clientId)

  const getCodeForEmail = async (): Promise<void> => {
    const email = searchEmail.trim()
    if (!email) return

    const account = accounts.find((a) => a.email.toLowerCase() === email.toLowerCase())
    if (!account) {
      notify(`未找到邮箱: ${email}`, 'error')
      return
    }
    if (account.authType !== 'oauth') {
      notify('该邮箱不支持 OAuth 验证码获取', 'error')
      return
    }

    setFetching(true)
    try {
      const code = await call(api.graph.getCode(account.id))
      setCurrentCode(code)
      if (code) {
        setCodeHistory((prev) => {
          const exists = prev.find((c) => c.email === code.email && c.code === code.code)
          if (exists) return prev
          return [code, ...prev].slice(0, 100)
        })
        notify(`${t('success')}: ${code.code}`, 'success')
      } else {
        notify(t('noCodeFound'), 'info')
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error')
    } finally {
      setFetching(false)
    }
  }

  const batchGetCodes = async (): Promise<void> => {
    setBatchFetching(true)
    try {
      const codes = await call(api.graph.batchGetCodes([]))
      for (const code of codes) {
        setCodeHistory((prev) => {
          const exists = prev.find((c) => c.email === code.email && c.code === code.code)
          if (exists) return prev
          return [code, ...prev].slice(0, 100)
        })
      }
      notify(`获取到 ${codes.length} 个验证码`, codes.length > 0 ? 'success' : 'info')
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error')
    } finally {
      setBatchFetching(false)
    }
  }

  const copyCode = (code: string): void => {
    navigator.clipboard.writeText(code)
    notify(t('copied'), 'success')
  }

  return (
    <div>
      <h1 className="page-title">{t('verificationTitle')}</h1>
      <p className="page-sub">{t('verificationSub')}</p>

      <div className="notice">
        <div>{t('apiEndpointHint', { port: apiPort })}</div>
        <code>{t('apiUsage', { port: apiPort })}</code>
      </div>

      {/* Search bar */}
      <div className="toolbar">
        <input
          style={{ flex: 1, maxWidth: 400 }}
          value={searchEmail}
          onChange={(e) => setSearchEmail(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && getCodeForEmail()}
          placeholder={t('enterEmail')}
          list="email-suggestions"
        />
        <datalist id="email-suggestions">
          {oauthAccounts.map((a) => (
            <option key={a.id} value={a.email} />
          ))}
        </datalist>
        <button
          className="primary"
          disabled={fetching || !searchEmail.trim()}
          onClick={getCodeForEmail}
        >
          {fetching ? t('gettingCode') : t('getCode')}
        </button>
        <button disabled={batchFetching || oauthAccounts.length === 0} onClick={batchGetCodes}>
          {batchFetching ? t('fetchingCodes') : t('fetchAllCodes')}
        </button>
      </div>

      {/* Current code result */}
      {currentCode && (
        <div
          style={{
            background: 'var(--panel)',
            border: '1px solid var(--border)',
            borderRadius: 12,
            padding: 20,
            marginBottom: 20
          }}
        >
          <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>
            {t('latestCode')}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span
              style={{
                fontSize: 32,
                fontWeight: 700,
                fontFamily: 'monospace',
                color: 'var(--green)',
                letterSpacing: 4
              }}
            >
              {currentCode.code}
            </span>
            <button className="small" onClick={() => copyCode(currentCode.code)}>
              {t('copy')}
            </button>
          </div>
          <div style={{ color: 'var(--muted)', fontSize: 12, marginTop: 8 }}>
            <div>{currentCode.email}</div>
            <div>{t('codeFrom', { from: currentCode.from })}</div>
            <div>{t('codeSubject', { subject: currentCode.subject })}</div>
            <div>
              {t('codeTime', {
                time: currentCode.receivedAt
                  ? new Date(currentCode.receivedAt).toLocaleString()
                  : '-'
              })}
            </div>
          </div>
        </div>
      )}

      {/* Code history */}
      {codeHistory.length > 0 && (
        <>
          <h3>{t('codeHistory')}</h3>
          <table>
            <thead>
              <tr>
                <th>{t('email')}</th>
                <th>验证码</th>
                <th>{t('subject')}</th>
                <th>{t('from')}</th>
                <th>{t('date')}</th>
                <th>{t('actions')}</th>
              </tr>
            </thead>
            <tbody>
              {codeHistory.map((code, i) => (
                <tr key={i}>
                  <td style={{ fontSize: 12 }}>{code.email}</td>
                  <td>
                    <span
                      style={{
                        fontFamily: 'monospace',
                        fontWeight: 700,
                        color: 'var(--green)',
                        fontSize: 16
                      }}
                    >
                      {code.code}
                    </span>
                  </td>
                  <td
                    style={{
                      fontSize: 12,
                      maxWidth: 200,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}
                  >
                    {code.subject}
                  </td>
                  <td style={{ fontSize: 12 }}>{code.from}</td>
                  <td style={{ fontSize: 12 }}>
                    {code.receivedAt ? new Date(code.receivedAt).toLocaleString() : '-'}
                  </td>
                  <td>
                    <button className="small" onClick={() => copyCode(code.code)}>
                      {t('copy')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {oauthAccounts.length === 0 && <div className="empty">{t('noMailboxes')}</div>}
    </div>
  )
}
