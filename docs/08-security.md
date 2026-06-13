# 8. Security Model

## Credentials at rest

- Secrets are encrypted via Electron
  [`safeStorage`](https://www.electronjs.org/docs/latest/api/safe-storage),
  which uses the OS keychain (libsecret on Linux, Keychain on macOS, DPAPI on
  Windows).
- Encrypted bytes are base64-encoded into `accounts.json` under a `secrets` map
  keyed by account id, **separate** from account metadata.
- If `safeStorage.isEncryptionAvailable()` is false, the app falls back to
  base64-encoded plaintext flagged `encrypted: false`. This is a clearly-marked
  degraded mode (e.g. some headless Linux setups without a keyring) — see
  "Hardening ideas" below.

## Process isolation

- `contextIsolation` is enabled; the renderer never has Node integration.
- The only renderer→main surface is the typed `window.api` bridge in
  `src/preload/index.ts`. The renderer cannot read the secrets map or call
  arbitrary Node APIs.
- Decryption happens only in the main process, inside `requireAccount`, at the
  moment a mail operation needs the password.

## HTML email rendering

- `MessageDetail.html` is rendered in a sandboxed iframe in `InboxView` to
  isolate remote/email markup from the app UI.

## Provider credential handling

- Admin credentials (Google service-account JSON, Microsoft client secret) are
  provided per provisioning run via `ProvisionRequest.config` and used only in
  the main process to construct the API client. They are not persisted by the
  provisioning flow itself (only the created mailbox's own password is stored if
  imported).

## Hardening ideas (not yet implemented)

- Optional app-level master password / OS-biometric unlock before decrypting.
- Persisting provider admin credentials in an encrypted profile (currently
  entered each run).
- Audit log of lifecycle actions.
- Configurable refusal to run when `safeStorage` is unavailable (fail-closed
  instead of plaintext fallback).

See the [Product Spec](./11-product-spec.md) for prioritization.
