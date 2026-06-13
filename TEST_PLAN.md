# Mail Manager — E2E Test Plan

Desktop app (Electron + React). Tested against a local GreenMail server (SMTP `127.0.0.1:3025`, IMAP `127.0.0.1:3143`, auth disabled so IMAP login auto-creates the mailbox). Goal: prove compliant mailbox **provisioning + unified management + concurrent creation + send/receive** end-to-end.

Code paths backing the flow:
- Provision UI: `src/renderer/src/components/ProvisionView.tsx` → `api.provision.run` → `src/main/ipc.ts:provisionRun` → `runBatch` (`src/main/concurrency.ts`, p-limit) → `genericImapProvider.createAccount` (`src/main/provisioning/genericImap.ts`, does `imapVerify` login).
- Mailbox list / Test / Send / Inbox: `src/renderer/src/components/AccountsView.tsx`, `ComposeModal.tsx`, `InboxView.tsx` → `api.mail.*` → `src/main/mail/imap.ts`, `smtp.ts`.

## Test 1 — Concurrently provision 3 mailboxes (primary flow)
Steps:
1. Click **Provision** in sidebar.
2. Provider = "Generic IMAP/SMTP server". Fill config: IMAP host `127.0.0.1`, IMAP port `3143`, SMTP host `127.0.0.1`, SMTP port `3025` (TLS unchecked).
3. Fill 3 mailbox rows (use "+ Add another mailbox"): `ops1@example.com`, `ops2@example.com`, `ops3@example.com`, each with username = email, password `Passw0rd!`.
4. Set Concurrency = `3`, keep "Import created mailboxes into management" checked.
5. Click **Create 3 mailbox(es)**.

Pass/fail:
- Progress bar reaches **3/3 completed · 3 ok · 0 failed**.
- Results list shows exactly 3 green lines `✓ ops1@example.com — imported`, `✓ ops2...`, `✓ ops3...`. **0** red `✗` lines.
- A toast reads `Provisioned 3/3 mailbox(es)`.
- FAIL if any row errors, count ≠ 3, or no rows appear (would indicate provisioning/IPC/concurrency broken).

## Test 2 — Mailboxes appear in unified management + connection test
Steps:
1. Click **Mailboxes**.
2. Confirm a table with 3 rows: ops1/ops2/ops3, Provider badge "Generic IMAP/SMTP", Status badge "active". Sidebar footer reads "3 mailbox(es) managed."
3. Click **Test** on `ops1@example.com`.

Pass/fail:
- Toast reads `IMAP: OK · SMTP: OK` (success styling).
- FAIL if toast shows `FAIL` for IMAP or SMTP, or fewer than 3 rows (would indicate store/credential decryption or connection logic broken).

## Test 3 — Send mail, then receive it in another mailbox (proves full lifecycle incl. receiving)
Steps:
1. In Mailboxes, click **Send** on `ops1@example.com`.
2. To = `ops2@example.com`, Subject = `Welcome ops2`, body = `Hello from ops1`. Click **Send**.
3. Expect toast `Message sent`.
4. Click **Inbox** on `ops2@example.com` (switches to Inbox tab).
5. Observe message list, click the message.

Pass/fail:
- ops2 Inbox shows **1 message** with subject `Welcome ops2` and From containing `ops1@example.com`.
- Opening it shows body text `Hello from ops1`, To `ops2@example.com`.
- FAIL if ops2 inbox is empty, subject/sender/body differ, or an error toast appears (would indicate SMTP send or IMAP receive broken).

## Negative sanity (1 quick check)
- In Provision, with no provider config hosts filled (clear IMAP host), attempt create → expect a red error result / error toast rather than a false success. Confirms failures are surfaced, not swallowed. (Optional, time permitting.)
