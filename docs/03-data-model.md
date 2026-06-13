# 3. Data Model

All cross-process contracts live in `src/shared/types.ts`.

## Enumerations

```ts
type ProviderKind  = 'generic-imap' | 'google-workspace' | 'microsoft-graph'
type AccountStatus = 'active' | 'suspended' | 'deleted'
```

## Core entities

### `MailAccount` (renderer-safe view of a mailbox)
| Field | Type | Notes |
|-------|------|-------|
| `id` | string | UUID |
| `displayName` | string | |
| `email` | string | |
| `username` | string | login username (defaults to email) |
| `providerKind` | ProviderKind | |
| `imap` | `ImapConfig` | `{ host, port, secure }` |
| `smtp` | `SmtpConfig` | `{ host, port, secure }` |
| `status` | AccountStatus | |
| `tags` | string[] | |
| `createdAt` / `updatedAt` | number | epoch ms |
| `notes?` | string | |
| `hasSecret` | boolean | whether an encrypted credential exists (the secret itself is never in this object) |

> Note the deliberate separation: `MailAccount` never carries the password. The
> renderer only learns *that* a secret exists via `hasSecret`.

### `AddAccountInput` (add/import)
Same shape as `MailAccount` minus server-managed fields, **plus** `password`.

### Mail messages
- `MessageSummary`: `{ uid, seq, subject, from, to, date, seen, snippet }`
- `MessageDetail extends MessageSummary`: adds `text: string` and `html: string | null`
- `SendMailInput`: `{ to, cc?, subject, text?, html? }`

### Provisioning
- `ProviderFieldSpec`: `{ key, label, type: 'text'|'password'|'number'|'boolean', required, placeholder?, help? }`
- `ProviderDescriptor`: `{ kind, name, description, configFields[], accountFields[] }` — drives the dynamic form in `ProvisionView`.
- `ProvisionRequest`: `{ providerKind, config, accounts[], concurrency, importToStore }`
- `ProvisionItemResult`: `{ index, email, ok, error?, importedAccountId? }`
- `JobProgressEvent`: `{ jobId, total, completed, succeeded, failed, lastResult?, done }`

### Result envelope
Every IPC call returns `IpcResult<T> = { ok: boolean; data?: T; error?: string }`.
The renderer unwraps it with `call<T>()` in `src/renderer/src/api.ts`, which
throws `error` when `ok` is false.

## Persisted store schema

`AccountStore` writes `<userData>/data/accounts.json`:

```jsonc
{
  "version": 1,
  "accounts": [ /* MailAccount[] */ ],
  "secrets": {
    "<accountId>": { "value": "<base64>", "encrypted": true }
  }
}
```

- `secrets` is kept **separate** from `accounts`.
- `value` is base64 of `safeStorage`-encrypted bytes when encryption is
  available (`encrypted: true`); otherwise base64 of plain UTF-8 with
  `encrypted: false` (clearly flagged) as a fallback.
- `list()` hides `deleted` accounts; `listAll()` returns everything.
- `remove(id)` deletes both the account and its secret.

userData path resolves to (per OS): `~/.config/mail-manager/data/` (Linux),
`~/Library/Application Support/mail-manager/data/` (macOS),
`%APPDATA%/mail-manager/data/` (Windows).
