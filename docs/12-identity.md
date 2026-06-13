# Account Vault & Connector Framework (Identity subsystem)

The **Account Vault** turns the app from a mailbox manager into a general
**account registration & management tool**: a unified, encrypted vault of
accounts you own across services (Google, GitHub, Microsoft, Amazon, or any
OAuth2 / token service), with **OAuth quick-login (SSO)**, **batch liveness
checks**, and an **extensible connector framework** — all on the same Electron
main/renderer split as the mailbox side.

> **Compliance boundary.** This subsystem signs in to accounts you **already
> own** via official OAuth2 / token APIs and probes **read-only** profile
> endpoints for liveness. It does **not** automate consumer sign-up, defeat
> CAPTCHAs/phone verification, or bypass any anti-abuse control. "Registration"
> is supported only where a provider exposes an **official** admin/SCIM API
> (e.g. Google Workspace / Microsoft 365 in the mailbox subsystem).

## Capabilities

| Capability | What it does |
|------------|--------------|
| **OAuth quick-login / SSO** | Authorization-Code + **PKCE** flow in an embedded `BrowserWindow`, with a loopback redirect server in the main process. The "log in with Google/GitHub/…" experience. |
| **Account vault** | Encrypted, cross-service store of access/refresh/id tokens or imported API keys, plus metadata (status, scopes, expiry, label, tags). |
| **Batch liveness checks** | Concurrent health probes across all accounts; auto-refreshes expired OAuth tokens before probing; reports `alive / expired / reauth / error`. |
| **Lifecycle** | Connect, re-login (remediation), remove. Remove deletes only the local vault entry, never the remote account. |
| **Extensibility** | New service = one `AccountConnector`. Generic OAuth2 and Generic API-token connectors cover most providers with **zero code**. |

## Architecture

```
renderer (IdentityView, ConnectAccountModal)
   │  window.api.identity.*  (preload bridge, typed)
   ▼
main process
   ├─ identity/ipc.ts        IPC handlers + smart liveness (refresh→probe)
   ├─ identity/oauth.ts      Auth-Code + PKCE engine (loopback + BrowserWindow)
   ├─ identity/vault.ts      Encrypted two-tier store (identities.json)
   └─ identity/connectors/   registry → { google, github, microsoft, amazon,
                                          generic-oauth2, generic-token }
```

Key source files:

- `src/shared/identity.ts` — shared contracts (`ConnectorDescriptor`,
  `IdentityAccount`, `ConnectRequest`, `LivenessResult`, …). Renderer types
  **never** carry tokens.
- `src/main/identity/oauth.ts` — `runAuthCodeFlow(spec)` and
  `refreshAccessToken(spec, refreshToken)`. Starts a `127.0.0.1:PORT` redirect
  server, opens a `BrowserWindow` at the authorize URL, captures `?code`,
  exchanges it (S256 PKCE) at the token endpoint, then tears the window down.
- `src/main/identity/connectors/types.ts` — the `AccountConnector` interface.
- `src/main/identity/vault.ts` — `IdentityVault` (see Data tiers below).
- `src/main/identity/ipc.ts` — channels and `probeIdentity()`.

## The `AccountConnector` interface

```ts
interface AccountConnector {
  descriptor: ConnectorDescriptor          // UI: kind, name, configFields, capabilities, authMethod
  oauth?(ctx: ConnectContext): OAuthSpec    // present ⇒ OAuth connector; absent ⇒ token connector
  probe(token: string, ctx: ConnectContext): Promise<ProfileResult>  // liveness / profile read
}
```

- **OAuth connectors** implement `oauth()` to resolve `{ authorizeUrl, tokenUrl,
  clientId, clientSecret?, scopes, redirectPort, usePkce }`. The engine handles
  the rest. `probe()` calls a read-only profile endpoint (`/userinfo`, `/user`,
  `/me`, …) and returns `{ accountKey, label, meta }`.
- **Token connectors** omit `oauth()`. `connect` validates the imported token by
  calling `probe()` directly; liveness re-probes with the stored token.

### Descriptor `configFields`

Each descriptor declares the form fields the modal renders (`key`, `label`,
`type`, `required`, `default`, `placeholder`, `help`). This is how the UI stays
generic: **adding a connector never touches the renderer.**

## Built-in connectors

| Kind | Auth | Authorize / Token / Profile | Notes |
|------|------|------------------------------|-------|
| `google` | OAuth2 + PKCE | accounts.google.com · oauth2.googleapis.com/token · openidconnect…/userinfo | `access_type=offline&prompt=consent` for a refresh token |
| `github` | OAuth2 | github.com/login/oauth/authorize · …/access_token · api.github.com/user | no PKCE, tokens don't expire (no refresh) |
| `microsoft` | OAuth2 + PKCE | login.microsoftonline.com/{tenant}/oauth2/v2.0/* · graph.microsoft.com/v1.0/me | `offline_access` scope; tenant configurable |
| `amazon` | OAuth2 + PKCE | amazon.com/ap/oa · api.amazon.com/auth/o2/token · api.amazon.com/user/profile | LWA `profile` scope |
| `generic-oauth2` | OAuth2 + PKCE | **all URLs user-supplied** | extend to any compliant provider, no code |
| `generic-token` | token/API key | profile URL user-supplied | import a PAT/bearer; header name/prefix configurable |

You supply your **own OAuth app** client ID/secret for the named providers
(register an app in each provider's developer console; redirect URI
`http://127.0.0.1:<port>/callback`). The generic connectors are also what the
local E2E test harness drives.

## Data tiers (`identities.json`)

`IdentityVault` keeps two tiers in one file at
`app.getPath('userData')/data/identities.json`:

1. **`identities[]` — renderer-safe metadata.** `id`, `connector`,
   `accountKey`, `label`, `status`, `scopes`, `expiresAt`, `hasRefreshToken`,
   `tags`, timestamps, `lastError`, and connector `meta` (URLs/clientId so
   liveness/refresh can rebuild the spec). **No tokens.**
2. **`secrets{}` — encrypted token bundles.** `{ accessToken?, refreshToken?,
   idToken?, token? }` serialized and encrypted with Electron `safeStorage`.
   When no OS keychain is available the value is base64 with `encrypted:false`
   so callers can tell OS-backed encryption was not in effect.

## Liveness logic (`probeIdentity`)

```
token connector:  probe(storedToken) → alive | (error) expired
oauth connector:  if expiresAt soon AND refresh token AND refresh capability:
                      refreshAccessToken(); on failure → reauth
                  probe(accessToken) → alive | (error) reauth
```

Batch checks run through `runBatch(items, concurrency, worker, onProgress)`
(see [Concurrency](./07-concurrency.md)); per-item failures never abort the
batch, and progress is streamed to the renderer via the `identity:progress`
event.

## IPC surface (`window.api.identity`)

| Method | Channel | Payload → Result |
|--------|---------|------------------|
| `connectors()` | `identity:connectors` | → `ConnectorDescriptor[]` |
| `list()` | `identity:list` | → `IdentityAccount[]` |
| `connect(req)` | `identity:connect` | `ConnectRequest` → `IdentityAccount` |
| `check(req)` | `identity:check` | `{ ids?, concurrency? }` → `LivenessResult[]` |
| `remove(id)` | `identity:remove` | `id` → `boolean` |
| `onProgress(cb)` | `identity:progress` (event) | → unsubscribe fn |

## Adding a new service

1. **Try the generic connectors first.** For most providers, "Connect account →
   Generic OAuth2" (fill authorize/token/profile URLs + your client ID) or
   "Generic API token" is enough — no build required.
2. **For a first-class connector**, add `src/main/identity/connectors/<svc>.ts`
   implementing `AccountConnector` (descriptor + `oauth?` + `probe`), then
   register it in `connectors/registry.ts`. The UI picks it up automatically
   from its descriptor.

## Local E2E test harness

`scripts/mock-idp.mjs` is a self-contained mock IdP (authorize consent page,
PKCE-verifying token endpoint, refresh grant, Bearer `/userinfo` and
`/apitoken`). It lets you exercise the full OAuth + liveness pipeline without
any real provider credentials. See [Testing](./10-testing.md) and
`IDENTITY_TEST_REPORT.md`.
