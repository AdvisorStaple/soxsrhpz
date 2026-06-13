# 1. Overview

## What it is

**Mail Manager** is a cross-platform desktop application (Electron + React +
TypeScript) that lets an administrator **provision** and **manage** email
mailboxes for domains, tenants, and servers they own or administer, and run the
full mailbox lifecycle from one place: create → connection-test → send →
receive → suspend → delete.

## Compliance boundary (read first)

This application is intentionally scoped to **authorized** mailbox operations:

- ✅ Creating users in **your own Google Workspace** domain (Admin SDK).
- ✅ Creating users in **your own Microsoft 365 / Entra** tenant (Graph API).
- ✅ Managing mailboxes on **IMAP/SMTP servers you operate** (self-hosted / test).
- ❌ It does **not** automate or script the public consumer sign-up flows of
  Gmail.com, Outlook.com, etc., and it does **not** defeat CAPTCHAs, phone
  verification, or other anti-abuse controls.

This boundary is enforced by design: every provider talks to an official admin
API or to a server you supply credentials for. There is no "headless browser
that fills sign-up forms" path.

## Feature list

- **Unified management dashboard** — all mailboxes in one table with provider,
  status, tags, and per-row actions.
- **Concurrent batch provisioning** — create many mailboxes at once with a
  configurable concurrency limit, a live progress bar, and per-row results.
- **Receive** — IMAP inbox viewer with message list + full message (plain text
  and sandboxed HTML).
- **Send** — SMTP compose/send.
- **Connection test** — one-click IMAP+SMTP verification per mailbox.
- **Lifecycle** — suspend / resume / remove; Google & Microsoft providers also
  support remote suspend/delete via their APIs.
- **Pluggable providers** — add a new backend by implementing one interface.
- **Encrypted credentials at rest** — OS keychain via Electron `safeStorage`.
- **Cross-platform packaging** — Linux (AppImage/deb/snap), Windows (NSIS),
  macOS (dmg).

## Technology stack

| Layer | Choice |
|-------|--------|
| Shell | Electron 39 |
| UI | React 19 + TypeScript |
| Bundler | electron-vite (Vite 7) |
| IMAP | [ImapFlow](https://imapflow.com/) |
| SMTP | [Nodemailer](https://nodemailer.com/) |
| Mail parsing | mailparser |
| Google | googleapis (Admin SDK Directory v1) |
| Microsoft | @azure/msal-node + @microsoft/microsoft-graph-client |
| Packaging | electron-builder |
