# Mail Manager — End-to-End Test Report

- **Date:** 2026-05-31
- **Build under test:** `mail-manager@1.0.0` (Electron 39, React, TypeScript), packaged Linux artifacts rebuilt after the concurrency fix.
- **Test mail server:** GreenMail standalone (Docker) — SMTP `127.0.0.1:3025`, IMAP `127.0.0.1:3143`. GreenMail auto-creates a mailbox on first IMAP login, so it exercises the real provisioning + IMAP/SMTP code paths without any third-party credentials.
- **Result:** **PASS — 3/3 tests passed.** 3 mailboxes provisioned concurrently, all appear under unified management as active, connection test passes, and a message sent from one mailbox is received by another with matching content.

> Compliance note: testing was done against a local server we operate (GreenMail). No consumer sign-up flow was automated or bypassed.

---

## Test 1 — Concurrently provision 3 mailboxes (Generic IMAP/SMTP)

**Steps:** Provision tab → Generic IMAP/SMTP → IMAP `127.0.0.1:3143`, SMTP `127.0.0.1:3025` → add 3 rows (`ops1@example.com`, `ops2@example.com`, `ops3@example.com`) → Concurrency = 3, "Import created mailboxes into management" enabled → **Create 3 mailbox(es)**.

**Expected:** progress reaches 3/3 with 0 failures; every row reports success; mailboxes imported.

**Result: PASS.** Progress bar at 100%, `3/3 completed · 3 ok · 0 failed`, results list shows `ops1/ops2/ops3 — imported` (green), toast "Provisioned 3/3 mailbox(es)", sidebar shows "3 mailbox(es) managed".

![Provision results: 3/3 completed, 0 failed, all imported](https://app.devin.ai/attachments/4c950747-1e9b-4cbb-96ed-d0b7ec6dfbb1/screenshot_05216be285034b10b27f3f89901647c6.png)

---

## Test 2 — Mailboxes appear in unified management + connection test

**Steps:** Mailboxes tab → confirm 3 rows → click **Test** on `ops1@example.com`.

**Expected:** 3 rows listed with provider "Generic IMAP/SMTP" and status "active"; test toast reports both IMAP and SMTP OK.

**Result: PASS.** All three mailboxes listed and active.

![Mailboxes list — ops1/ops2/ops3 active](https://app.devin.ai/attachments/c8677fba-7a0f-426d-b106-174ba5afbd1b/screenshot_21c9f61ff61746bea6cc3a96678901ee.png)

Connection test toast: **"IMAP: OK · SMTP: OK"**.

![Connection test toast: IMAP OK SMTP OK](https://app.devin.ai/attachments/b3348666-e88b-4512-bf70-fb03232feb86/screenshot_61b7aa25887c4b6ebe9154e206774cfb.png)

---

## Test 3 — Send mail (ops1 → ops2) and receive it

**Steps:** Mailboxes → **Send** on `ops1` → To `ops2@example.com`, Subject "Welcome ops2", body "Hello from ops1 - this is a compliant test message." → Send. Then open **Inbox** for `ops2`.

**Expected:** toast "Message sent"; `ops2` inbox shows exactly 1 message from `ops1` with matching subject and body.

**Result: PASS.** Toast "Message sent"; `ops2` inbox shows "1 message(s)" — "Welcome ops2" from `ops1@example.com`, body matches.

![ops2 inbox shows the received message with matching from/subject/body](https://app.devin.ai/attachments/540ba385-c08b-4b2e-82cd-fb0363dc2c72/screenshot_5a392c2834bb4603b5456ec2f94c1331.png)

---

## Notes / fixes applied during testing

- **Concurrency bug fixed.** The batch runner originally used the `p-limit`
  package, which is ESM-only and threw `pLimit is not a function` inside the
  CommonJS main-process bundle. Replaced with a small local promise pool
  (`runPool` in `src/main/concurrency.ts`); the shipped `app.asar` was verified
  to contain `runPool` and zero `pLimit` references.
- Lint, typecheck, and production build all pass clean.
