# 10. Testing

## Local test mail server — GreenMail

GreenMail auto-creates a mailbox on first IMAP login, so it exercises the real
provisioning + IMAP/SMTP code paths with **no third-party credentials**.

```bash
docker run -d --name greenmail -p 3025:3025 -p 3143:3143 \
  greenmail/standalone:latest
# SMTP 127.0.0.1:3025 · IMAP 127.0.0.1:3143
```

The renderer ships a **GreenMail** preset (`src/renderer/src/presets.ts`) with
these exact host/port values.

## End-to-end test plan

See [`../TEST_PLAN.md`](../TEST_PLAN.md). Summary:

1. **Provision** 3 mailboxes concurrently (Generic IMAP/SMTP → GreenMail),
   concurrency = 3, import enabled. Expect `3/3 · 3 ok · 0 failed`.
2. **Manage** — all 3 appear `active`; connection test on one returns
   `IMAP: OK · SMTP: OK`.
3. **Send + receive** — send from mailbox A to mailbox B; B's inbox shows the
   message with matching subject/body.

## Latest result

All three tests **passed** (see `../test-report.md` for screenshots). Mailboxes
`ops1/ops2/ops3` were provisioned concurrently, listed as active, connection
tested OK, and a message sent from `ops1` was received by `ops2`.

## Known fix validated by testing

`p-limit` (ESM-only) caused `pLimit is not a function` in the CommonJS main
bundle during the first provisioning attempt. It was replaced with the local
`runPool` (see [Concurrency](./07-concurrency.md)); re-tests pass and the
packaged `app.asar` contains no `pLimit` reference.

## Helper script

`scripts/smoketest.mjs` performs a direct IMAP/SMTP round-trip against GreenMail
(independent of the UI) for quick protocol sanity checks.
