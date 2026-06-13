# Account Manager — Compliant Cross-Platform Account & Mailbox Manager

A cross-platform desktop application (Electron + React + TypeScript) that is a
**universal account registration & management tool**. It has two subsystems on
one shared core:

- **Account Vault** — a unified, encrypted vault of accounts you own across
  services (Google, GitHub, Microsoft, Amazon, or any OAuth2 / token service),
  with **OAuth quick-login (SSO)**, **batch liveness checks**, and an
  **extensible connector framework**. See
  [docs/12-identity.md](./docs/12-identity.md).
- **Mailbox Manager** — provisioning and managing email mailboxes through
  official, authorized provider APIs, with unified lifecycle management: list,
  connection-test, send, receive, suspend, and remove — plus **concurrent batch
  provisioning**.

> ⚠️ **Compliance / scope.** This tool signs in to accounts you **already own**
> via official OAuth2 / token APIs and probes read-only profile endpoints for
> liveness, and only creates mailboxes through mechanisms you are authorized to
> use: your own Google Workspace organization, your own Microsoft 365 tenant, or
> self-hosted / generic IMAP&SMTP servers you operate. It does **not** automate,
> script, or bypass the public sign-up flows of consumer services (Gmail.com,
> GitHub.com, Outlook.com, Amazon.com, etc.), and it does not defeat CAPTCHAs,
> phone verification, or any anti-abuse control. "Registration" is supported
> only where a provider exposes an **official** admin/SCIM API. Use it only
> against accounts, domains, tenants, and servers you own or administer.

---

## Features

### Account Vault (identity)

- **OAuth quick-login / SSO** — Authorization-Code + **PKCE** in an embedded
  `BrowserWindow` with a loopback redirect server. Built-in connectors for
  **Google, GitHub, Microsoft, Amazon**, plus **Generic OAuth2** and **Generic
  API token** connectors that extend to any provider with no code.
- **Encrypted account vault** — cross-service access/refresh/id tokens or
  imported API keys, stored encrypted; renderer only ever sees token-free
  metadata.
- **Batch liveness checks** — concurrent health probes that auto-refresh
  expired OAuth tokens and report `alive / expired / needs re-auth`.
- **Extensible connector framework** — add a service by implementing one
  `AccountConnector` (descriptor + `oauth?` + `probe`); the UI is generated
  from the descriptor. See [docs/12-identity.md](./docs/12-identity.md).

### Mailbox manager

- **Unified mailbox management** — single dashboard for all mailboxes:
  status, provider, tags, and per-mailbox actions (Test / Inbox / Send /
  Suspend / Remove).
- **Receive mail** — IMAP inbox viewer (folder list, message list, full
  message body with plain-text and sandboxed HTML rendering) via
  [ImapFlow](https://imapflow.com/).
- **Send mail** — SMTP compose/send via
  [Nodemailer](https://nodemailer.com/).
- **Concurrent batch provisioning** — create many mailboxes at once with a
  configurable concurrency limit and a live progress bar + per-row results.
- **Pluggable provider adapters** (see below) — add a new provider by
  implementing one interface.
- **Encrypted credential storage at rest** — secrets are encrypted with the OS
  keychain via Electron [`safeStorage`](https://www.electronjs.org/docs/latest/api/safe-storage)
  (libsecret / Keychain / DPAPI), with a base64 fallback when no keychain is
  available.
- **Cross-platform packaging** — Linux (AppImage / deb / snap), Windows
  (NSIS), macOS (dmg) via electron-builder.

---

## Architecture

```
┌────────────────────────────── Renderer (React) ──────────────────────────────┐
│  App.tsx ─ Mailboxes / Provision / Inbox views, Compose & Add modals, toasts   │
│         │  window.api (typed, contextIsolation)                                │
└─────────┼──────────────────────────────────────────────────────────────────────┘
          │ IPC (preload contextBridge)
┌─────────▼──────────────────────────── Main (Node.js) ─────────────────────────┐
│  ipc.ts            channel handlers (accounts:*, mail:*, provision:*)          │
│  store.ts          AccountStore — encrypted JSON (safeStorage)                 │
│  concurrency.ts    runBatch + runPool (local promise pool)                     │
│  mail/imap.ts      imapVerify / imapListMessages / imapGetMessage  (ImapFlow)  │
│  mail/smtp.ts      smtpVerify / smtpSend                          (Nodemailer) │
│  provisioning/     MailProvider adapters + registry                            │
│    ├─ genericImap.ts   self-hosted / GreenMail (auth-on-login)                 │
│    ├─ google.ts        Google Workspace Admin SDK Directory API                │
│    └─ microsoft.ts     Microsoft Graph (MSAL client credentials)              │
└────────────────────────────────────────────────────────────────────────────────┘
```

- **Process split.** All credential handling and mail/network protocol work
  happens in the **main** process. The renderer never sees raw secrets; it
  talks to the main process over a typed IPC bridge exposed in
  `src/preload/index.ts` with context isolation enabled.
- **Shared types.** `src/shared/types.ts` is the single source of truth for the
  data contracts shared across both processes.

### Provider adapters

Each provider implements the `MailProvider` interface
(`src/main/provisioning/types.ts`):

```ts
export interface MailProvider {
  descriptor: ProviderDescriptor
  validate(ctx: ProvisionContext): Promise<void>
  createAccount(ctx: ProvisionContext, spec: ProvisionAccountSpec): Promise<ProvisionedAccount>
  suspendUser?(ctx: ProvisionContext, email: string): Promise<void>
  deleteUser?(ctx: ProvisionContext, email: string): Promise<void>
}
```

Built-in providers:

| Provider | Mechanism | Credentials you supply |
| --- | --- | --- |
| **Generic IMAP/SMTP** | Authenticates against your server; on servers configured to auto-provision on first login (e.g. GreenMail) the mailbox is created. Otherwise the mailbox must already exist (created by your server's admin tooling). | host/port for IMAP & SMTP, per-mailbox login + password |
| **Google Workspace** | [Admin SDK Directory API](https://developers.google.com/admin-sdk/directory) `users.insert` | service-account JSON + domain-wide delegation, admin subject email |
| **Microsoft 365 / Entra** | [Microsoft Graph](https://learn.microsoft.com/graph/api/user-post-users) `POST /users` | tenant ID, client ID, client secret (app registration with `User.ReadWrite.All`) |

To add a provider, implement `MailProvider` and register it in
`src/main/provisioning/registry.ts`.

---

## Project setup

```bash
npm install
```

### Development

```bash
npm run dev
```

### Lint / typecheck / build

```bash
npm run lint
npm run typecheck
npm run build
```

### Package (distributables)

```bash
npm run build:linux   # AppImage + deb + snap  → dist/
npm run build:win     # NSIS installer         → dist/   (run on Windows)
npm run build:mac     # dmg                     → dist/   (run on macOS)
```

> Cross-OS packaging notes: build each target on its own OS (or a matching CI
> runner). Windows NSIS and macOS dmg/code-signing toolchains are not available
> when building from Linux. The Linux artifacts in this repo were built and the
> app verified end-to-end on Linux — see `TEST_PLAN.md`.

---

## Configuring the real providers

### Google Workspace
1. In Google Cloud, create a **service account** and enable the Admin SDK API.
2. In the Workspace Admin console, grant the service account **domain-wide
   delegation** for the scope `https://www.googleapis.com/auth/admin.directory.user`.
3. In the Provision tab choose **Google Workspace**, paste the service-account
   JSON, and set the **admin subject** (a super-admin email to impersonate) and
   your **primary domain**.

### Microsoft 365 / Entra ID
1. Register an app in Entra ID; add the **application** permission
   `User.ReadWrite.All` and grant admin consent.
2. Create a **client secret**.
3. In the Provision tab choose **Microsoft 365**, and supply tenant ID, client
   ID, client secret, and the user domain.

### Generic IMAP/SMTP (and local testing)
Point it at any IMAP/SMTP server you operate. For a zero-credential local test
server, this repo was verified against **GreenMail** (auto-creates mailboxes on
first IMAP login):

```bash
docker run -d --name greenmail -p 3025:3025 -p 3143:3143 \
  greenmail/standalone:latest
# SMTP 127.0.0.1:3025 · IMAP 127.0.0.1:3143
```

---

## Documentation (wiki)

A DeepWiki-style wiki lives in [`docs/`](./docs/README.md):

- [Overview](./docs/01-overview.md) · [Architecture](./docs/02-architecture.md) ·
  [Data Model](./docs/03-data-model.md) · [IPC API](./docs/04-ipc-api.md)
- [Providers](./docs/05-providers.md) · [Mail Protocols](./docs/06-mail-protocols.md) ·
  [Concurrency](./docs/07-concurrency.md) · [Security](./docs/08-security.md)
- [Build & Release](./docs/09-build-and-release.md) · [Testing](./docs/10-testing.md)
- [Product Spec & Feature Review (PM)](./docs/11-product-spec.md)

> The project is currently a local workspace. Push it to a GitHub repo to have
> [DeepWiki](https://deepwiki.com/) index it automatically; until then `docs/`
> is the equivalent, hand-authored wiki.

## Testing

See [`TEST_PLAN.md`](./TEST_PLAN.md). The end-to-end suite provisions 3
mailboxes concurrently, verifies they appear as active, runs a connection test,
and sends + receives a message between two of them.
