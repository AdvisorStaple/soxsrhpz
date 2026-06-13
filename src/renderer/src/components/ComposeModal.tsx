import { useState } from 'react'
import type { MailAccount, SendMailInput } from '../../../shared/types'

export function ComposeModal({
  account,
  onClose,
  onSend
}: {
  account: MailAccount
  onClose: () => void
  onSend: (mail: SendMailInput) => Promise<void>
}): React.JSX.Element {
  const [to, setTo] = useState('')
  const [subject, setSubject] = useState('')
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)

  const submit = async (): Promise<void> => {
    setSending(true)
    try {
      await onSend({ to, subject, text })
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>Send mail from {account.email}</h3>
        <div className="field">
          <label>To *</label>
          <input
            value={to}
            onChange={(e) => setTo(e.target.value)}
            placeholder="recipient@example.com"
          />
        </div>
        <div className="field">
          <label>Subject</label>
          <input value={subject} onChange={(e) => setSubject(e.target.value)} />
        </div>
        <div className="field">
          <label>Message</label>
          <textarea value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <div className="modal-actions">
          <button onClick={onClose}>Cancel</button>
          <button className="primary" disabled={sending || !to} onClick={submit}>
            {sending ? 'Sending…' : 'Send'}
          </button>
        </div>
      </div>
    </div>
  )
}
