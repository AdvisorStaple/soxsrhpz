import nodemailer from 'nodemailer'
import type { SmtpConfig, SendMailInput } from '../../shared/types'

export interface SmtpAuth {
  config: SmtpConfig
  user: string
  pass: string
  fromEmail: string
  fromName?: string
}

function transport(auth: SmtpAuth): nodemailer.Transporter {
  return nodemailer.createTransport({
    host: auth.config.host,
    port: auth.config.port,
    secure: auth.config.secure,
    auth: { user: auth.user, pass: auth.pass },
    tls: { rejectUnauthorized: false }
  })
}

export async function smtpVerify(auth: SmtpAuth): Promise<void> {
  const t = transport(auth)
  await t.verify()
  t.close()
}

export async function smtpSend(auth: SmtpAuth, mail: SendMailInput): Promise<string> {
  const t = transport(auth)
  try {
    const info = await t.sendMail({
      from: auth.fromName ? `${auth.fromName} <${auth.fromEmail}>` : auth.fromEmail,
      to: mail.to,
      cc: mail.cc || undefined,
      subject: mail.subject,
      text: mail.text || undefined,
      html: mail.html || undefined
    })
    return info.messageId
  } finally {
    t.close()
  }
}
