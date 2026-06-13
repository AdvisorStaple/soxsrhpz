import { app, safeStorage } from 'electron'
import { join } from 'path'
import { randomUUID } from 'crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import type { ConnectorKind, IdentityAccount, IdentityStatus } from '../../shared/identity'

/** Secret material kept encrypted, separate from renderer-facing metadata. */
export interface TokenBundle {
  accessToken?: string
  refreshToken?: string
  idToken?: string
  /** For token connectors: the imported raw token. */
  token?: string
}

interface StoredSecret {
  value: string
  encrypted: boolean
}

interface VaultFile {
  version: number
  identities: IdentityAccount[]
  secrets: Record<string, StoredSecret>
}

const EMPTY: VaultFile = { version: 1, identities: [], secrets: {} }

export interface UpsertIdentityInput {
  connector: ConnectorKind
  accountKey: string
  label: string
  scopes?: string
  expiresAt?: number
  meta?: Record<string, string>
  tokens: TokenBundle
}

/**
 * Persists managed identities (multi-service accounts) to JSON in userData.
 * Tokens are encrypted with Electron safeStorage and stored apart from the
 * metadata that the renderer can see.
 */
export class IdentityVault {
  private file: string
  private data: VaultFile

  constructor(customDir?: string) {
    const dir = customDir ?? join(app.getPath('userData'), 'data')
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
    this.file = join(dir, 'identities.json')
    this.data = this.load()
  }

  private load(): VaultFile {
    try {
      if (!existsSync(this.file)) return { ...EMPTY }
      const parsed = JSON.parse(readFileSync(this.file, 'utf8')) as VaultFile
      return { version: 1, identities: parsed.identities ?? [], secrets: parsed.secrets ?? {} }
    } catch {
      return { ...EMPTY }
    }
  }

  private persist(): void {
    writeFileSync(this.file, JSON.stringify(this.data, null, 2), 'utf8')
  }

  private encrypt(secret: string): StoredSecret {
    try {
      if (safeStorage.isEncryptionAvailable()) {
        return { value: safeStorage.encryptString(secret).toString('base64'), encrypted: true }
      }
    } catch {
      // fall through
    }
    return { value: Buffer.from(secret, 'utf8').toString('base64'), encrypted: false }
  }

  private decrypt(s: StoredSecret | undefined): string | null {
    if (!s) return null
    const buf = Buffer.from(s.value, 'base64')
    if (s.encrypted) {
      try {
        return safeStorage.decryptString(buf)
      } catch {
        return null
      }
    }
    return buf.toString('utf8')
  }

  list(): IdentityAccount[] {
    return this.data.identities
  }

  get(id: string): IdentityAccount | undefined {
    return this.data.identities.find((a) => a.id === id)
  }

  getTokens(id: string): TokenBundle | null {
    const raw = this.decrypt(this.data.secrets[id])
    if (raw === null) return null
    try {
      return JSON.parse(raw) as TokenBundle
    } catch {
      return null
    }
  }

  /** Insert or update by (connector, accountKey). */
  upsert(input: UpsertIdentityInput): IdentityAccount {
    const now = Date.now()
    const existing = this.data.identities.find(
      (a) => a.connector === input.connector && a.accountKey === input.accountKey
    )
    const account: IdentityAccount = existing
      ? { ...existing }
      : {
          id: randomUUID(),
          connector: input.connector,
          accountKey: input.accountKey,
          label: input.label,
          status: 'unknown',
          hasRefreshToken: false,
          tags: [],
          createdAt: now,
          updatedAt: now
        }
    account.label = input.label || account.label
    account.scopes = input.scopes
    account.expiresAt = input.expiresAt
    account.meta = input.meta
    account.hasRefreshToken = Boolean(input.tokens.refreshToken)
    account.status = 'alive'
    account.lastCheckedAt = now
    account.lastError = undefined
    account.updatedAt = now

    if (!existing) this.data.identities.push(account)
    else this.data.identities = this.data.identities.map((a) => (a.id === account.id ? account : a))

    this.data.secrets[account.id] = this.encrypt(JSON.stringify(input.tokens))
    this.persist()
    return account
  }

  /** Update tokens (e.g. after a refresh) without changing identity. */
  updateTokens(id: string, tokens: TokenBundle, expiresAt?: number): void {
    const acc = this.get(id)
    if (!acc) return
    this.data.secrets[id] = this.encrypt(JSON.stringify(tokens))
    acc.hasRefreshToken = Boolean(tokens.refreshToken)
    acc.expiresAt = expiresAt
    acc.updatedAt = Date.now()
    this.persist()
  }

  setStatus(id: string, status: IdentityStatus, error?: string): IdentityAccount | undefined {
    const acc = this.get(id)
    if (!acc) return undefined
    acc.status = status
    acc.lastError = error
    acc.lastCheckedAt = Date.now()
    acc.updatedAt = Date.now()
    this.persist()
    return acc
  }

  remove(id: string): boolean {
    const before = this.data.identities.length
    this.data.identities = this.data.identities.filter((a) => a.id !== id)
    delete this.data.secrets[id]
    this.persist()
    return this.data.identities.length < before
  }
}
