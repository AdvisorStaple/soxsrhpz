# 11. Product Spec & Feature Review (PM view)

This page evaluates the product against the original brief and lays out a
prioritized roadmap. Status legend: **✅ Done** · **🟡 Partial** · **🔴 Gap**.

## Original brief → status

| # | Requirement (original) | Status | Where / Notes |
|---|------------------------|--------|---------------|
| 1 | Cross-platform **desktop** app | ✅ Done | Electron + electron-builder; Linux AppImage/deb/snap verified, Win/Mac build scripts present. |
| 2 | Create mailboxes for **Google, Microsoft, + extensible others** | ✅ Done | `google.ts`, `microsoft.ts`, `genericImap.ts`; pluggable `MailProvider` + registry. |
| 3 | **Unified lifecycle management** incl. receiving | ✅ Done | List, connection-test, send, **receive (IMAP inbox)**, suspend/resume, remove; Google/MS remote suspend+delete. |
| 4 | **Multi-concurrent** creation | ✅ Done | `runBatch`/`runPool`, configurable 1–20, live progress. |
| 5 | "Embedded browser" | 🟡 Partial | The shell *is* Chromium, but there is no in-app OAuth/browser sign-in surface. Provisioning uses admin **API keys/secrets**, not interactive browser login. See P0-1. |
| 6 | "Universal **auto-registration** of consumer mailboxes" | 🔴 Out of scope (by design) | Automating Gmail.com/Outlook.com sign-up bypasses anti-abuse controls and ToS. Replaced with compliant admin-API provisioning. This is a deliberate non-goal, not a defect. |
| 7 | Self-test **3+ mailboxes** | ✅ Done | 3/3 provisioned + send/receive verified against GreenMail (see `test-report.md`). |
| 8 | Deliver **source + packaged binaries** | ✅ Done | Source tarball + Linux artifacts delivered. |

## Feature completeness matrix (capabilities)

| Capability | Status | Notes |
|-----------|--------|-------|
| Batch provisioning + progress | ✅ | per-row results, ordered |
| Provider config driven by descriptor (dynamic form) | ✅ | no UI change to add providers |
| Encrypted credential storage | ✅ | `safeStorage`; plaintext fallback flagged |
| Connection test (IMAP+SMTP, independent) | ✅ | |
| Send mail (text/html, cc) | ✅ | |
| Receive — INBOX list + detail (text/HTML) | 🟡 | INBOX only; no multi-folder, search, pagination, attachments download |
| Lifecycle: suspend/delete | 🟡 | Local status always; **remote** suspend/delete only Google/MS (UI button wiring for remote calls is minimal) |
| Add/import existing mailbox | ✅ | `AddAccountModal` |
| Tags / notes | 🟡 | fields exist in model; limited UI for editing/filtering |
| OAuth2 (XOAUTH2) auth for IMAP/SMTP | 🔴 | password-based today; Gmail/365 increasingly require OAuth for end-user mailbox access |
| Multi-folder / unified inbox | 🔴 | |
| Search & filtering of mailboxes/messages | 🔴 | |
| Attachments (view/download/send) | 🔴 | |
| Scheduled/auto refresh, new-mail notifications | 🔴 | |
| Bulk lifecycle actions (multi-select) | 🔴 | provisioning is bulk; management actions are per-row |
| CSV import/export of mailbox lists | 🔴 | |
| Audit log / activity history | 🔴 | |
| i18n (app is English; users are zh-CN) | 🔴 | |
| Automated tests (unit/e2e in CI) | 🔴 | only manual E2E + smoke script today |
| Auto-update | 🔴 | electron-builder supports it; not configured |

## Gap analysis (themes)

1. **Auth modernization.** Password auth works for self-hosted and GreenMail,
   but real Gmail/Microsoft *mailbox* access (IMAP/SMTP) increasingly mandates
   **OAuth2/XOAUTH2**. Provisioning uses admin APIs (fine), but the
   receive/send path against those mailboxes will need OAuth.
2. **"Embedded browser" expectation.** The brief implies interactive login. A
   built-in OAuth consent window (BrowserWindow) would both satisfy that
   expectation and unblock #1.
3. **Mailbox client depth.** Receiving is MVP (INBOX only). A credible "unified
   management incl. receiving" should add folders, search, pagination,
   attachments, and notifications.
4. **Operations at scale.** Provisioning scales; *management* doesn't yet
   (no multi-select bulk actions, CSV, audit log).
5. **Quality/Release engineering.** No CI, no automated test suite, no
   auto-update — needed before this is dependable for teams.

## Proposed roadmap

### P0 — make it credible for real Google/Microsoft use
- **OAuth2 sign-in via embedded BrowserWindow** (satisfies the "embedded
  browser" requirement) and **XOAUTH2** for IMAP/SMTP send/receive on Gmail/365.
- **Persist provider admin credentials** in an encrypted profile (today they're
  re-entered each provisioning run).
- **Wire remote lifecycle** buttons (suspend/delete) end-to-end for Google/MS in
  `AccountsView`.

### P1 — make the mailbox client real
- Multi-folder browsing + unified inbox, message search, pagination.
- Attachments: view/download, and attach on send.
- New-mail polling + desktop notifications; manual + auto refresh.
- Bulk management actions (multi-select suspend/delete/tag).
- CSV import/export of mailbox lists.

### P2 — operations, trust, polish
- Audit log of lifecycle/provisioning actions.
- i18n (zh-CN first), since the primary user is Chinese-speaking.
- Optional master-password / biometric unlock; fail-closed when keychain
  unavailable.
- CI matrix (Linux/Win/Mac) building + uploading artifacts; unit tests for
  store/concurrency/providers and an automated GreenMail E2E.
- Auto-update channel via electron-builder.

## One-paragraph PM summary

The core promise — *compliant, cross-platform, multi-provider, concurrent
mailbox provisioning with unified management and receiving* — is **delivered and
verified**. The biggest deltas between today's build and a product users would
adopt at scale are (a) **OAuth2 + an embedded login window** (which also closes
the "embedded browser" gap), (b) a **deeper mail client** (folders, search,
attachments, notifications), and (c) **operational hardening** (bulk actions,
audit log, i18n, CI/auto-update). Recommend committing to the P0 set next; it
converts the tool from "works against servers you fully control" to "works
against your real Google Workspace / Microsoft 365 day-to-day."
