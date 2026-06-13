# Account Vault — E2E Test Report (OAuth quick-login + batch liveness)

**Date:** 2026-05-31
**Build:** typecheck ✅ · lint ✅ · `electron-vite build` ✅
**Harness:** local mock OAuth2/identity provider (`scripts/mock-idp.mjs`) on `127.0.0.1:9988`
exercising the **Generic OAuth2** and **Generic API token** connectors. The mock implements a
real Authorization-Code + **PKCE (S256)** flow, refresh-token grant, and Bearer-protected
profile endpoints, so the production code paths (loopback redirect server, embedded
`BrowserWindow`, token exchange, liveness probe) are tested unchanged.

> Compliance note: this tool signs in to accounts **you already own** via official OAuth2 /
> token APIs and probes read-only profile endpoints for liveness. It does **not** automate
> consumer sign-up or bypass anti-abuse controls. The Google / GitHub / Microsoft / Amazon
> connectors use the same engine; they only need your own OAuth app's client ID/secret.

## Result summary — 6/6 passed

| # | Test | Result |
|---|------|--------|
| 1 | Sign in via embedded OAuth2 (quick login); store account as alive | ✅ pass |
| 2 | Manage multiple accounts across connectors in one vault | ✅ pass |
| 3 | Run concurrent batch liveness checks across all accounts | ✅ pass |
| 4 | Flag accounts as not-alive when the provider is unreachable | ✅ pass |
| 5 | Restore a flagged OAuth account to alive after re-login | ✅ pass |
| 6 | Remove an account from the vault (remote account untouched) | ✅ pass |

---

### 1. Embedded OAuth2 quick-login → alive

Empty encrypted vault on startup:

![empty vault](https://app.devin.ai/attachments/fc336cfe-ef29-4add-8cae-1b7d2d2fb0de/screenshot_fda5dc954652493a9febf85fe3929409.png)

Clicking **Sign in** opens an embedded `BrowserWindow` on the provider's authorize URL
(loopback redirect + PKCE). The consent screen lists the owned accounts:

![embedded consent](https://app.devin.ai/attachments/ef226a6b-5ad5-42c3-97c5-1be84e7e09ca/screenshot_5f1782f2e5194c019af9ef0b27a0eca2.png)

After authorizing, the loopback server captures the code, the main process exchanges it
(with the PKCE verifier) for tokens, probes the profile endpoint, and stores the account as
**alive / refreshable**.

### 2. Multiple connectors in one vault

Three OAuth2 accounts (alice/bob/carol) plus one **imported API token** account
("CI service token", validated against its profile endpoint at import time) — all alive:

![four accounts alive](https://app.devin.ai/attachments/50dab3a2-cc5a-4b9c-81b2-6a10be4aa708/screenshot_7420718781bc462a8f0207176475aa0b.png)

### 3. Concurrent batch liveness

**Check all liveness** (concurrency = 5) probes every account in parallel and refreshes
expired OAuth tokens first. Result: **4/4 alive**, all `Last checked` timestamps updated together:

![batch 4/4 alive](https://app.devin.ai/attachments/659d4c3d-8b54-404a-960a-4d99f4c327f6/screenshot_d2f1dc8ce6194ceda40b2239cffb55d7.png)

### 4. Failure detection (provider unreachable)

The mock provider was killed, then **Check all liveness** re-run. The vault correctly reports
**0/4 alive** — OAuth accounts → `needs re-auth`, the token account → `expired`, each with the
underlying error surfaced:

![0/4 alive](https://app.devin.ai/attachments/df82f27a-4e86-45ed-9b9b-dc3ee4495594/screenshot_03bd23c0d3484ad28a79b94ed55359a6.png)

### 5. Re-login remediation

Re-running OAuth quick-login for alice restores her row to **alive** (the existing row is
de-duplicated/updated, not duplicated). bob/carol remain flagged until they too re-auth:

![alice restored](https://app.devin.ai/attachments/5b80fd1a-cbf8-4ba1-881a-14052956f4af/screenshot_cfaae6de18ca45de80978df108c8f504.png)

### 6. Remove (lifecycle)

**Remove** prompts for confirmation ("Does not delete the remote account.") and drops only the
local vault entry:

![bob removed](https://app.devin.ai/attachments/576d7bc6-6799-471a-a0dc-66eddc0c4618/screenshot_88394f471ab7450a8836f841b6f2148b.png)

---

## Security / storage verification

`~/.config/mail-manager/data/identities.json` has two tiers:

- **Renderer-safe metadata** (`identities[]`): status, label, scopes, `expiresAt`,
  `hasRefreshToken`, connector config — **never contains tokens**.
- **Secrets** (`secrets{}`): the token bundle, stored via Electron `safeStorage`.

A grep for plaintext token strings (`at-…`, `rt-…`, `tok-alive`) in the file returned **0**.

> **Environment caveat:** this VM has no OS keyring/D-Bus, so `safeStorage.isEncryptionAvailable()`
> is `false` and the vault uses its **base64 fallback** (`"encrypted": false` flag set per entry).
> On a real desktop (macOS Keychain / Windows DPAPI / Linux libsecret) the same code encrypts the
> bundle with the OS key (`"encrypted": true`). The fallback is deliberate and explicitly flagged
> so callers can tell whether OS-backed encryption was in effect.

## How to reproduce

```bash
node scripts/mock-idp.mjs 9988      # terminal 1 — mock IdP
npm run start                       # terminal 2 — the app
# Connect account → Generic OAuth2:
#   Authorize URL  http://127.0.0.1:9988/authorize
#   Token URL      http://127.0.0.1:9988/token
#   Client ID      demo-app
#   Profile URL    http://127.0.0.1:9988/userinfo
# Authorize as alice/bob/carol → Check all liveness.
# Generic API token: Profile URL http://127.0.0.1:9988/apitoken, key field "email", token "tok-alive".
```
