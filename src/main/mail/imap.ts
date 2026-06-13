import { ImapFlow } from 'imapflow'
import { simpleParser } from 'mailparser'
import type { ImapConfig, MessageSummary, MessageDetail } from '../../shared/types'

export interface ImapAuth {
  config: ImapConfig
  user: string
  pass: string
}

function client(auth: ImapAuth): ImapFlow {
  return new ImapFlow({
    host: auth.config.host,
    port: auth.config.port,
    secure: auth.config.secure,
    auth: { user: auth.user, pass: auth.pass },
    logger: false,
    // GreenMail / self-signed test servers: don't fail on self-signed certs.
    tls: { rejectUnauthorized: false }
  })
}

export async function imapVerify(auth: ImapAuth): Promise<void> {
  const c = client(auth)
  await c.connect()
  await c.logout()
}

export async function imapListFolders(auth: ImapAuth): Promise<string[]> {
  const c = client(auth)
  await c.connect()
  try {
    const list = await c.list()
    return list.map((l) => l.path)
  } finally {
    await c.logout()
  }
}

function toText(value: unknown): string {
  if (value == null) return ''
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.map(toText).join(', ')
  if (typeof value === 'object') {
    const obj = value as { text?: string; address?: string; name?: string }
    if (obj.text) return obj.text
    if (obj.address) return obj.name ? `${obj.name} <${obj.address}>` : obj.address
  }
  return String(value)
}

export async function imapListMessages(
  auth: ImapAuth,
  folder = 'INBOX',
  limit = 30
): Promise<MessageSummary[]> {
  const c = client(auth)
  await c.connect()
  try {
    const lock = await c.getMailboxLock(folder)
    try {
      const mailbox = c.mailbox
      const total = mailbox && typeof mailbox !== 'boolean' ? mailbox.exists : 0
      if (!total) return []
      const start = Math.max(1, total - limit + 1)
      const range = `${start}:*`
      const out: MessageSummary[] = []
      for await (const msg of c.fetch(range, {
        uid: true,
        envelope: true,
        flags: true,
        bodyStructure: false
      })) {
        const env = msg.envelope
        out.push({
          uid: msg.uid,
          seq: msg.seq,
          subject: env?.subject ?? '(no subject)',
          from:
            env?.from?.map((a) => (a.name ? `${a.name} <${a.address}>` : a.address)).join(', ') ??
            '',
          to: env?.to?.map((a) => a.address).join(', ') ?? '',
          date: env?.date ? new Date(env.date).toISOString() : '',
          seen: msg.flags ? msg.flags.has('\\Seen') : false,
          snippet: ''
        })
      }
      return out.reverse()
    } finally {
      lock.release()
    }
  } finally {
    await c.logout()
  }
}

export async function imapGetMessage(
  auth: ImapAuth,
  folder: string,
  uid: number
): Promise<MessageDetail> {
  const c = client(auth)
  await c.connect()
  try {
    const lock = await c.getMailboxLock(folder)
    try {
      const msg = await c.fetchOne(
        String(uid),
        { uid: true, source: true, envelope: true, flags: true },
        { uid: true }
      )
      if (!msg || !msg.source) throw new Error('Message not found')
      const parsed = await simpleParser(msg.source)
      const env = msg.envelope
      return {
        uid,
        seq: msg.seq,
        subject: parsed.subject ?? env?.subject ?? '(no subject)',
        from: toText(parsed.from) || (env?.from?.map((a) => a.address).join(', ') ?? ''),
        to: toText(parsed.to) || (env?.to?.map((a) => a.address).join(', ') ?? ''),
        date: parsed.date ? parsed.date.toISOString() : '',
        seen: msg.flags ? msg.flags.has('\\Seen') : false,
        snippet: (parsed.text ?? '').slice(0, 200),
        text: parsed.text ?? '',
        html: typeof parsed.html === 'string' ? parsed.html : null
      }
    } finally {
      lock.release()
    }
  } finally {
    await c.logout()
  }
}
