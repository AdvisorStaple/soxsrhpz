# 6. Mail Protocols

## Receiving — IMAP (`src/main/mail/imap.ts`, ImapFlow)

Auth shape passed to every function:
```ts
{ config: ImapConfig, user: string, pass: string }
```

- **`imapVerify(auth)`** — opens an authenticated connection and closes it.
  Used both for login validation (`mail:test`) and as the "register/confirm"
  step in the Generic provider.
- **`imapListMessages(auth, folder, limit)`** — opens the folder (default
  `INBOX`), fetches the most recent `limit` messages, returns `MessageSummary[]`
  (uid, seq, subject, from, to, date, seen flag, snippet).
- **`imapGetMessage(auth, folder, uid)`** — fetches the full source for a uid
  and parses it with `mailparser` into `MessageDetail` (adds `text` and `html`).

`ImapConfig.secure`: `true` = implicit TLS (e.g. 993); `false` = plain /
STARTTLS (e.g. 143, or GreenMail's 3143).

## Sending — SMTP (`src/main/mail/smtp.ts`, Nodemailer)

Auth shape:
```ts
{ config: SmtpConfig, user: string, pass: string, fromEmail: string, fromName?: string }
```

- **`smtpVerify(auth)`** — builds a transport and calls Nodemailer `verify()`.
- **`smtpSend(auth, mail)`** — sends `SendMailInput` (`to`, optional `cc`,
  `subject`, `text`/`html`), returns the provider message id.

`SmtpConfig.secure`: `true` = implicit TLS (465); `false` = STARTTLS/plain (587,
25, or GreenMail's 3025).

## Folder support

The inbox viewer currently targets `INBOX` (the list call defaults the folder).
Multi-folder browsing is a known enhancement (see the
[Product Spec](./11-product-spec.md)).
