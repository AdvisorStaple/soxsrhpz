import { useEffect, useState, useCallback } from 'react'
import type {
  GraphMessage,
  MailAccount,
  MessageDetail,
  MessageSummary
} from '../../../shared/types'
import { api, call } from '../api'
import { useI18n } from '../i18n'

interface UnifiedMessage {
  id: string
  subject: string
  from: string
  to: string
  date: string
  seen: boolean
  snippet: string
  // IMAP-specific
  uid?: number
  // Graph-specific
  graphId?: string
}

export function InboxView({
  account,
  notify
}: {
  account: MailAccount
  notify: (msg: string, kind: 'info' | 'success' | 'error') => void
}): React.JSX.Element {
  const { t } = useI18n()
  const isOAuth = account.authType === 'oauth' && account.clientId
  const [messages, setMessages] = useState<UnifiedMessage[]>([])
  const [selectedDetail, setSelectedDetail] = useState<{
    subject: string
    from: string
    to: string
    date: string
    text: string
    html: string | null
  } | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [showHtml, setShowHtml] = useState(false)

  const refresh = useCallback(async (): Promise<void> => {
    setLoading(true)
    setSelectedDetail(null)
    setSelectedId(null)
    try {
      if (isOAuth) {
        const list = await call(api.graph.listMessages(account.id, 50))
        setMessages(
          list.map((m: GraphMessage) => ({
            id: m.id,
            subject: m.subject || t('noSubject'),
            from: m.from,
            to: m.to,
            date: m.date,
            seen: m.isRead,
            snippet: m.bodyPreview,
            graphId: m.id
          }))
        )
      } else {
        const list = await call(api.mail.listMessages(account.id, 'INBOX', 50))
        setMessages(
          list.map((m: MessageSummary) => ({
            id: String(m.uid),
            subject: m.subject || t('noSubject'),
            from: m.from,
            to: m.to,
            date: m.date,
            seen: m.seen,
            snippet: m.snippet,
            uid: m.uid
          }))
        )
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error')
    } finally {
      setLoading(false)
    }
  }, [account.id, isOAuth, notify, t])

  useEffect(() => {
    let active = true
    const load = async (): Promise<void> => {
      setLoading(true)
      setSelectedDetail(null)
      setSelectedId(null)
      try {
        if (isOAuth) {
          const list = await call(api.graph.listMessages(account.id, 50))
          if (!active) return
          setMessages(
            list.map((m: GraphMessage) => ({
              id: m.id,
              subject: m.subject || t('noSubject'),
              from: m.from,
              to: m.to,
              date: m.date,
              seen: m.isRead,
              snippet: m.bodyPreview,
              graphId: m.id
            }))
          )
        } else {
          const list = await call(api.mail.listMessages(account.id, 'INBOX', 50))
          if (!active) return
          setMessages(
            list.map((m: MessageSummary) => ({
              id: String(m.uid),
              subject: m.subject || t('noSubject'),
              from: m.from,
              to: m.to,
              date: m.date,
              seen: m.seen,
              snippet: m.snippet,
              uid: m.uid
            }))
          )
        }
      } catch (err) {
        if (!active) return
        notify(err instanceof Error ? err.message : String(err), 'error')
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => {
      active = false
    }
  }, [account.id, isOAuth, notify, t])

  const open = async (m: UnifiedMessage): Promise<void> => {
    setSelectedId(m.id)
    try {
      if (m.graphId) {
        const detail = await call(api.graph.getMessage(account.id, m.graphId))
        setSelectedDetail({
          subject: detail.subject || t('noSubject'),
          from: detail.from,
          to: detail.to,
          date: detail.date,
          text: detail.bodyPreview || '',
          html: detail.body || null
        })
      } else if (m.uid !== undefined) {
        const detail = (await call(
          api.mail.getMessage(account.id, 'INBOX', m.uid)
        )) as MessageDetail
        setSelectedDetail({
          subject: detail.subject || t('noSubject'),
          from: detail.from,
          to: detail.to,
          date: detail.date,
          text: detail.text || '',
          html: detail.html
        })
      }
      setShowHtml(false)
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error')
    }
  }

  return (
    <div>
      <div className="toolbar">
        <strong>
          {t('inboxTitle')} · {account.email}
        </strong>
        <button className="small" onClick={refresh} disabled={loading}>
          {loading ? t('loadingMails') : t('refreshMail')}
        </button>
        <span className="page-sub" style={{ margin: 0 }}>
          {t('messageCount', { count: messages.length })}
        </span>
      </div>

      <div className="inbox-layout">
        <div className="msg-list">
          {messages.length === 0 && <div className="empty">{t('noMessages')}</div>}
          {messages.map((m) => (
            <div
              key={m.id}
              className={`msg-item ${m.seen ? '' : 'unread'} ${selectedId === m.id ? 'selected' : ''}`}
              onClick={() => open(m)}
            >
              <div className="subj">{m.subject}</div>
              <div className="meta">{m.from || t('unknownSender')}</div>
              <div className="meta">{m.date ? new Date(m.date).toLocaleString() : ''}</div>
            </div>
          ))}
        </div>

        <div className="msg-view">
          {!selectedDetail && <div className="empty">{t('selectMessage')}</div>}
          {selectedDetail && (
            <>
              <h2>{selectedDetail.subject}</h2>
              <div className="headers">
                <div>
                  <strong>{t('from')}:</strong> {selectedDetail.from}
                </div>
                <div>
                  <strong>{t('to')}:</strong> {selectedDetail.to}
                </div>
                <div>
                  <strong>{t('date')}:</strong>{' '}
                  {selectedDetail.date ? new Date(selectedDetail.date).toLocaleString() : ''}
                </div>
              </div>
              {selectedDetail.html && (
                <button
                  className="small"
                  style={{ marginBottom: 12 }}
                  onClick={() => setShowHtml((v) => !v)}
                >
                  {showHtml ? t('viewText') : t('viewHtml')}
                </button>
              )}
              {showHtml && selectedDetail.html ? (
                <iframe
                  className="msg-iframe"
                  sandbox=""
                  srcDoc={selectedDetail.html}
                  title="message"
                />
              ) : (
                <div className="msg-body">{selectedDetail.text || t('emptyBody')}</div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
