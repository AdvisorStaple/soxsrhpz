import { useEffect, useState, useCallback } from 'react'
import type { MailAccount, MessageDetail, MessageSummary } from '../../../shared/types'
import { api, call } from '../api'

export function InboxView({
  account,
  notify
}: {
  account: MailAccount
  notify: (msg: string, kind: 'info' | 'success' | 'error') => void
}): React.JSX.Element {
  const [messages, setMessages] = useState<MessageSummary[]>([])
  const [selected, setSelected] = useState<MessageDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [showHtml, setShowHtml] = useState(false)

  const refresh = useCallback(async (): Promise<void> => {
    setLoading(true)
    setSelected(null)
    try {
      const list = await call(api.mail.listMessages(account.id, 'INBOX', 50))
      setMessages(list)
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error')
    } finally {
      setLoading(false)
    }
  }, [account.id, notify])

  useEffect(() => {
    let active = true
    call(api.mail.listMessages(account.id, 'INBOX', 50))
      .then((list) => {
        if (!active) return
        setMessages(list)
        setSelected(null)
        setLoading(false)
      })
      .catch((err) => {
        if (!active) return
        notify(err instanceof Error ? err.message : String(err), 'error')
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [account.id, notify])

  const open = async (m: MessageSummary): Promise<void> => {
    try {
      const detail = await call(api.mail.getMessage(account.id, 'INBOX', m.uid))
      setSelected(detail)
      setShowHtml(false)
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error')
    }
  }

  return (
    <div>
      <div className="toolbar">
        <strong>Inbox · {account.email}</strong>
        <button className="small" onClick={refresh} disabled={loading}>
          {loading ? 'Loading…' : 'Refresh'}
        </button>
        <span className="page-sub" style={{ margin: 0 }}>
          {messages.length} message(s)
        </span>
      </div>

      <div className="inbox-layout">
        <div className="msg-list">
          {messages.length === 0 && <div className="empty">No messages</div>}
          {messages.map((m) => (
            <div
              key={m.uid}
              className={`msg-item ${m.seen ? '' : 'unread'} ${selected?.uid === m.uid ? 'selected' : ''}`}
              onClick={() => open(m)}
            >
              <div className="subj">{m.subject}</div>
              <div className="meta">{m.from}</div>
              <div className="meta">{m.date ? new Date(m.date).toLocaleString() : ''}</div>
            </div>
          ))}
        </div>

        <div className="msg-view">
          {!selected && <div className="empty">Select a message to read</div>}
          {selected && (
            <>
              <h2>{selected.subject}</h2>
              <div className="headers">
                <div>
                  <strong>From:</strong> {selected.from}
                </div>
                <div>
                  <strong>To:</strong> {selected.to}
                </div>
                <div>
                  <strong>Date:</strong>{' '}
                  {selected.date ? new Date(selected.date).toLocaleString() : ''}
                </div>
              </div>
              {selected.html && (
                <button
                  className="small"
                  style={{ marginBottom: 12 }}
                  onClick={() => setShowHtml((v) => !v)}
                >
                  {showHtml ? 'View plain text' : 'View HTML'}
                </button>
              )}
              {showHtml && selected.html ? (
                <iframe className="msg-iframe" sandbox="" srcDoc={selected.html} title="message" />
              ) : (
                <div className="msg-body">{selected.text || '(empty body)'}</div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
