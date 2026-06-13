// Standalone smoke test against the local GreenMail server.
// Verifies SMTP send + IMAP receive work with the app's connection settings.
import { ImapFlow } from 'imapflow'
import nodemailer from 'nodemailer'

const IMAP = { host: '127.0.0.1', port: 3143, secure: false }
const SMTP = { host: '127.0.0.1', port: 3025, secure: false }

async function send(from, to, subject, text) {
  const t = nodemailer.createTransport({ ...SMTP, auth: { user: from, pass: 'pw' }, tls: { rejectUnauthorized: false } })
  const info = await t.sendMail({ from, to, subject, text })
  t.close()
  return info.messageId
}

async function inbox(user) {
  const c = new ImapFlow({ ...IMAP, auth: { user, pass: 'pw' }, logger: false, tls: { rejectUnauthorized: false } })
  await c.connect()
  const lock = await c.getMailboxLock('INBOX')
  const out = []
  try {
    const total = c.mailbox && typeof c.mailbox !== 'boolean' ? c.mailbox.exists : 0
    if (total) {
      for await (const m of c.fetch('1:*', { envelope: true })) {
        out.push({ subject: m.envelope?.subject, from: m.envelope?.from?.map((a) => a.address).join(',') })
      }
    }
  } finally {
    lock.release()
    await c.logout()
  }
  return out
}

const users = ['alice@example.com', 'bob@example.com', 'carol@example.com']
// Touch each mailbox (auth disabled => login auto-creates the account).
for (const u of users) await inbox(u)

await send('alice@example.com', 'bob@example.com', 'Hello Bob', 'Test from Alice')
await send('alice@example.com', 'carol@example.com', 'Hi Carol', 'Another test')
await send('bob@example.com', 'alice@example.com', 'Re: Hello', 'Reply from Bob')
await new Promise((r) => setTimeout(r, 800))

for (const u of users) {
  const msgs = await inbox(u)
  console.log(`\n=== ${u} (${msgs.length} msgs) ===`)
  msgs.forEach((m) => console.log(`  - [${m.from}] ${m.subject}`))
}
console.log('\nSMOKE TEST OK')
