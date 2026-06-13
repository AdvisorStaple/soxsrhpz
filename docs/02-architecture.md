# 2. Architecture

## Process model

Electron runs two trusted contexts; Mail Manager keeps a hard line between them:

- **Main process** (Node.js): owns all secrets, file I/O, and network/mail
  protocol work. Nothing sensitive leaves it in clear text.
- **Renderer process** (React): pure UI. It can only reach the main process
  through a small, typed bridge (`window.api`) exposed by the **preload** script
  with `contextIsolation` enabled.

```
┌──────────────────────────── Renderer (React, sandboxed) ───────────────────────────┐
│  App.tsx                                                                            │
│   ├─ AccountsView   (list / test / send / inbox / suspend / remove)                 │
│   ├─ ProvisionView  (provider config + batch rows + concurrency + live progress)    │
│   ├─ InboxView      (folders → message list → message detail)                       │
│   ├─ ComposeModal / AddAccountModal / Toast                                         │
│   └─ api.ts         (unwraps IpcResult<T>)                                          │
│            │  window.api.{accounts,mail,provision}.*                                │
└────────────┼────────────────────────────────────────────────────────────────────────┘
             │  contextBridge (preload/index.ts)  —  IPC invoke / event
┌────────────▼──────────────────────────── Main (Node.js) ────────────────────────────┐
│  index.ts          app lifecycle, BrowserWindow (1200×800), registerIpc(store)      │
│  ipc.ts            channel handlers; wrap() → IpcResult<T>                           │
│  store.ts          AccountStore: encrypted JSON in userData/data/accounts.json      │
│  concurrency.ts    runBatch + runPool (local promise pool) + progress emit          │
│  mail/imap.ts      imapVerify / imapListMessages / imapGetMessage   (ImapFlow)       │
│  mail/smtp.ts      smtpVerify / smtpSend                            (Nodemailer)     │
│  provisioning/                                                                       │
│    types.ts        MailProvider interface + str/num/bool helpers                    │
│    registry.ts     getProvider(kind) / listProviderDescriptors()                    │
│    genericImap.ts  self-hosted / GreenMail (auth-on-login)                          │
│    google.ts       Google Workspace Admin SDK Directory API                         │
│    microsoft.ts    Microsoft Graph (MSAL client-credentials)                        │
└──────────────────────────────────────────────────────────────────────────────────────┘
                          shared/types.ts — single source of truth for contracts
```

## Module responsibilities

| Module | Responsibility |
|--------|----------------|
| `src/main/index.ts` | App lifecycle, window creation, wires `AccountStore` → `registerIpc`. |
| `src/main/ipc.ts` | Declares channel names (`CH`), registers handlers, normalizes every result into `IpcResult<T>`. |
| `src/main/store.ts` | `AccountStore` — load/persist JSON, encrypt/decrypt secrets, CRUD + status. |
| `src/main/concurrency.ts` | `runBatch(items, concurrency, worker, onProgress)` backed by `runPool`. |
| `src/main/mail/imap.ts` | IMAP verify / list / fetch via ImapFlow + mailparser. |
| `src/main/mail/smtp.ts` | SMTP verify / send via Nodemailer. |
| `src/main/provisioning/*` | Provider adapters and registry. |
| `src/preload/index.ts` | Exposes typed `window.api`; mirrors `CH`. |
| `src/renderer/src/*` | React views, modals, toasts, presets, API unwrapper. |
| `src/shared/types.ts` | Types shared by both processes. |

## Request lifecycle (example: connection test)

1. User clicks **Test** in `AccountsView`.
2. Renderer calls `window.api.mail.test(id)` → `ipcRenderer.invoke('mail:test', id)`.
3. Main `CH.mailTest` handler loads the account + decrypts its secret
   (`requireAccount`), runs `imapVerify` then `smtpVerify`, and returns a
   `ConnectionTestResult` wrapped in `IpcResult`.
4. `api.ts#call()` unwraps it; `AccountsView` shows a toast
   `IMAP: OK · SMTP: OK` (or the captured error).

## Provisioning lifecycle (batch)

1. `ProvisionView` builds a `ProvisionRequest` (provider kind, config, account
   rows, concurrency, importToStore) and calls `window.api.provision.run`.
2. `CH.provisionRun` resolves the provider, calls `provider.validate(ctx)` once,
   then `runBatch` invokes `provider.createAccount` for each row up to
   `concurrency` at a time.
3. After each row, a `JobProgressEvent` is pushed on `CH.provisionProgress`;
   `ProvisionView` updates the progress bar and results list live.
4. On success, if `importToStore` is set and the provider returned an
   `importable`, the mailbox is added to `AccountStore`.
