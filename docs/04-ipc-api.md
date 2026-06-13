# 4. IPC API Reference

Channels are declared once in `src/main/ipc.ts` (`CH`) and mirrored in
`src/preload/index.ts`. Every handler returns `IpcResult<T>`. The renderer calls
them through `window.api`.

## Channel table

| `window.api` method | Channel | Args | Returns (`data`) |
|---------------------|---------|------|------------------|
| `accounts.list()` | `accounts:list` | — | `MailAccount[]` |
| `accounts.add(input)` | `accounts:add` | `AddAccountInput` | `MailAccount` |
| `accounts.update(id, patch)` | `accounts:update` | `id, Partial<AddAccountInput>` | `MailAccount?` |
| `accounts.remove(id)` | `accounts:remove` | `id` | `boolean` |
| `accounts.setStatus(id, status)` | `accounts:setStatus` | `id, AccountStatus` | `MailAccount?` |
| `mail.test(id)` | `mail:test` | `id` | `ConnectionTestResult` |
| `mail.listMessages(id, folder?, limit?)` | `mail:listMessages` | `id, folder='INBOX', limit=30` | `MessageSummary[]` |
| `mail.getMessage(id, folder, uid)` | `mail:getMessage` | `id, folder, uid` | `MessageDetail` |
| `mail.send(id, mail)` | `mail:send` | `id, SendMailInput` | `string` (messageId) |
| `provision.providers()` | `provision:providers` | — | `ProviderDescriptor[]` |
| `provision.run(req)` | `provision:run` | `ProvisionRequest` | `ProvisionItemResult[]` |
| `provision.onProgress(cb)` | `provision:progress` (event) | `cb(JobProgressEvent)` | unsubscribe fn |

## Notes & contracts

- **Error handling.** Handlers wrap their body in `wrap()`, so thrown errors
  become `{ ok: false, error }` rather than rejected promises. Always unwrap via
  `call()` (`src/renderer/src/api.ts`) which re-throws `error`.
- **`requireAccount(store, id)`** loads the account and decrypts its secret; it
  throws `Account not found` or `No stored credential for this account`. Used by
  every `mail:*` handler.
- **`mail:test`** runs IMAP and SMTP independently and reports each side's
  status/error separately (`imapOk`, `imapError`, `smtpOk`, `smtpError`) so a
  half-working mailbox is still diagnosable.
- **`provision:run`** validates the provider once, then fans out via `runBatch`.
  Progress is streamed on `provision:progress`; the final return is the ordered
  per-row results. `lastResult` in progress events carries either the latest
  success value or the latest error (see `lastErr`).
- **`provision.onProgress`** returns an unsubscribe function — call it on
  component unmount to avoid listener leaks.

## Example (renderer)

```ts
import { call } from './api'

// Provision two mailboxes with concurrency 2 and import them.
const results = await call(window.api.provision.run({
  providerKind: 'generic-imap',
  config: { imapHost: '127.0.0.1', imapPort: 3143, imapSecure: false,
            smtpHost: '127.0.0.1', smtpPort: 3025, smtpSecure: false },
  accounts: [
    { email: 'a@example.com', password: 'pw1' },
    { email: 'b@example.com', password: 'pw2' }
  ],
  concurrency: 2,
  importToStore: true
}))
```
