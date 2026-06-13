# 5. Provider Adapters

Providers are the pluggable backends that actually create mailboxes. They all
implement the same interface and are looked up by `ProviderKind`.

## The `MailProvider` contract (`src/main/provisioning/types.ts`)

```ts
interface MailProvider {
  descriptor: ProviderDescriptor
  validate(ctx: ProvisionContext): Promise<void>
  createAccount(ctx: ProvisionContext, spec: ProvisionAccountSpec): Promise<ProvisionedAccount>
  suspendUser?(ctx: ProvisionContext, email: string): Promise<void>
  deleteUser?(ctx: ProvisionContext, email: string): Promise<void>
}

interface ProvisionContext { config: Record<string, string | number | boolean> }
interface ProvisionedAccount { email: string; importable?: AddAccountInput }
```

- `descriptor` drives the dynamic UI: `configFields` render the provider config
  form, `accountFields` render each mailbox row.
- `validate` is called **once** before a batch (cheap credential/connectivity
  check).
- `createAccount` provisions one mailbox and optionally returns an `importable`
  so the new mailbox can be added to local management with sensible IMAP/SMTP
  defaults.
- `suspendUser` / `deleteUser` are optional remote-lifecycle hooks.

Helpers `str(obj,key)`, `num(obj,key,default)`, `bool(obj,key)` safely coerce
the free-form config/spec maps.

## Built-in providers

### Generic IMAP/SMTP — `generic-imap` (`genericImap.ts`)
- **Config:** IMAP host/port/secure, SMTP host/port/secure.
- **Per account:** email, optional login username, password, optional display name.
- **createAccount:** calls `imapVerify` with the credentials. On servers that
  auto-provision on first login (e.g. GreenMail) this *creates* the mailbox; on
  others it *confirms* the mailbox exists (created by your server's admin tools).
- **Default import:** uses the configured IMAP/SMTP server settings.
- **Use for:** Mailcow / Mailu / Dovecot / Postfix and the GreenMail test server.

### Google Workspace — `google-workspace` (`google.ts`)
- **Mechanism:** Admin SDK Directory API via a service-account JWT with
  domain-wide delegation, impersonating an admin (`subject`).
- **Scope:** `https://www.googleapis.com/auth/admin.directory.user`.
- **Config:** service-account JSON, admin email to impersonate.
- **Per account:** primary email, given/family name, initial password.
- **createAccount:** `users.insert` with `changePasswordAtNextLogin: true`.
- **Lifecycle:** `suspendUser` → `users.update({suspended:true})`; `deleteUser`
  → `users.delete`.
- **Default import:** `imap.gmail.com:993` / `smtp.gmail.com:465` (implicit TLS).

### Microsoft 365 / Entra — `microsoft-graph` (`microsoft.ts`)
- **Mechanism:** MSAL `ConfidentialClientApplication` client-credentials → Graph.
- **Permission:** `User.ReadWrite.All` (application, admin-consented).
- **Config:** tenant ID, client ID, client secret.
- **Per account:** userPrincipalName, display name, mail nickname, initial password.
- **createAccount:** `POST /users` with `forceChangePasswordNextSignIn: true`.
- **Lifecycle:** `suspendUser` → `PATCH {accountEnabled:false}`; `deleteUser`
  → `DELETE /users/{upn}`.
- **Default import:** `outlook.office365.com:993` / `smtp.office365.com:587` (STARTTLS).

## Registry (`registry.ts`)

```ts
getProvider(kind): MailProvider            // throws on unknown kind
listProviderDescriptors(): ProviderDescriptor[]   // for the UI selector
```

## Adding a new provider

1. Create `src/main/provisioning/<name>.ts` exporting a `MailProvider` with a
   `descriptor` (define `configFields` + `accountFields`).
2. Implement `validate` and `createAccount` (and optionally `suspendUser` /
   `deleteUser`).
3. Add `kind` to the `ProviderKind` union in `src/shared/types.ts`.
4. Register it in `registry.ts`.
5. (Optional) add a server preset in `src/renderer/src/presets.ts` and a label
   in `PROVIDER_LABELS`.

No renderer changes are required — the form is generated from the descriptor.
