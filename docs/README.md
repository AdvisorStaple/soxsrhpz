# Mail Manager — Wiki

DeepWiki-style documentation for the **Mail Manager** desktop application — a
compliant, cross-platform tool for provisioning and managing email mailboxes
through official, authorized provider APIs.

> This wiki mirrors what DeepWiki would generate from the repository. Once the
> project is pushed to a GitHub repo, it can be indexed by
> [DeepWiki](https://deepwiki.com/) directly; until then these pages are the
> source of truth.

## Pages

| # | Page | Contents |
|---|------|----------|
| 1 | [Overview](./01-overview.md) | What the app is, scope, compliance boundary, feature list |
| 2 | [Architecture](./02-architecture.md) | Process model, module map, request lifecycle, diagrams |
| 3 | [Data Model](./03-data-model.md) | Shared types, persisted store schema, encryption |
| 4 | [IPC API Reference](./04-ipc-api.md) | Every channel, `window.api` surface, payloads |
| 5 | [Provider Adapters](./05-providers.md) | `MailProvider` contract, Generic/Google/Microsoft, adding a provider |
| 6 | [Mail Protocols](./06-mail-protocols.md) | IMAP receive (ImapFlow), SMTP send (Nodemailer) |
| 7 | [Concurrency](./07-concurrency.md) | `runBatch` / `runPool`, progress events |
| 8 | [Security Model](./08-security.md) | Credential encryption, context isolation, threat notes |
| 9 | [Build & Release](./09-build-and-release.md) | Dev, lint/typecheck, packaging for Linux/Win/Mac |
| 10 | [Testing](./10-testing.md) | GreenMail setup, E2E test plan, results |
| 11 | [Product Spec & Feature Review](./11-product-spec.md) | PM completeness matrix, gaps, roadmap |
| 12 | [Account Vault & Connector Framework](./12-identity.md) | OAuth quick-login, liveness checks, `AccountConnector`, vault tiers |

## Quick links

- Source entry points: `src/main/index.ts` (main), `src/preload/index.ts` (bridge), `src/renderer/src/App.tsx` (UI)
- Shared contracts: `src/shared/types.ts`
- Provider registry: `src/main/provisioning/registry.ts`
- Account connector registry: `src/main/identity/connectors/registry.ts`
- Identity contracts: `src/shared/identity.ts`
