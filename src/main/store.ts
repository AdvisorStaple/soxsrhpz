import { app, safeStorage } from 'electron'
import { join } from 'path'
import { randomUUID } from 'crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import type { AddAccountInput, MailAccount, AccountStatus } from '../shared/types'

interface StoredSecret {
  // base64 of safeStorage-encrypted bytes, or base64 of plain utf8 when
  // encryption is unavailable (clearly flagged).
  value: string
  encrypted: boolean
}

interface StoreFile {
  version: number
  accounts: MailAccount[]
  secrets: Record<string, StoredSecret>
}

const EMPTY: StoreFile = { version: 1, accounts: [], secrets: {} }

/**
 * Persists managed mailboxes to a JSON file in the app's userData directory.
 * Account credentials are encrypted with Electron safeStorage (OS keychain /
 * libsecret) and kept separate from the metadata exposed to the renderer.
 */
export class AccountStore {
  private file: string
  private data: StoreFile

  constructor(customDir?: string) {
    const dir = customDir ?? join(app.getPath('userData'), 'data')
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
    this.file = join(dir, 'accounts.json')
    this.data = this.load()
  }

  private load(): StoreFile {
    try {
      if (!existsSync(this.file)) return { ...EMPTY }
      const raw = readFileSync(this.file, 'utf8')
      const parsed = JSON.parse(raw) as StoreFile
      return { version: 1, accounts: parsed.accounts ?? [], secrets: parsed.secrets ?? {} }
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
      // fall through to plain storage
    }
    return { value: Buffer.from(secret, 'utf8').toString('base64'), encrypted: false }
  }

  getSecret(accountId: string): string | null {
    const s = this.data.secrets[accountId]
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

  list(): MailAccount[] {
    return this.data.accounts.filter((a) => a.status !== 'deleted')
  }

  listAll(): MailAccount[] {
    return this.data.accounts
  }

  get(id: string): MailAccount | undefined {
    return this.data.accounts.find((a) => a.id === id)
  }

  add(input: AddAccountInput): MailAccount {
    const now = Date.now()
    const account: MailAccount = {
      id: randomUUID(),
      displayName: input.displayName || input.email,
      email: input.email,
      username: input.username || input.email,
      providerKind: input.providerKind,
      imap: input.imap,
      smtp: input.smtp,
      status: 'active',
      tags: input.tags ?? [],
      createdAt: now,
      updatedAt: now,
      notes: input.notes,
      hasSecret: Boolean(input.password)
    }
    this.data.accounts.push(account)
    if (input.password) {
      this.data.secrets[account.id] = this.encrypt(input.password)
    }
    this.persist()
    return account
  }

  update(id: string, patch: Partial<AddAccountInput>): MailAccount | undefined {
    const acc = this.get(id)
    if (!acc) return undefined
    if (patch.displayName !== undefined) acc.displayName = patch.displayName
    if (patch.email !== undefined) acc.email = patch.email
    if (patch.username !== undefined) acc.username = patch.username
    if (patch.imap !== undefined) acc.imap = patch.imap
    if (patch.smtp !== undefined) acc.smtp = patch.smtp
    if (patch.tags !== undefined) acc.tags = patch.tags
    if (patch.notes !== undefined) acc.notes = patch.notes
    if (patch.password) {
      this.data.secrets[id] = this.encrypt(patch.password)
      acc.hasSecret = true
    }
    acc.updatedAt = Date.now()
    this.persist()
    return acc
  }

  setStatus(id: string, status: AccountStatus): MailAccount | undefined {
    const acc = this.get(id)
    if (!acc) return undefined
    acc.status = status
    acc.updatedAt = Date.now()
    this.persist()
    return acc
  }

  remove(id: string): boolean {
    const before = this.data.accounts.length
    this.data.accounts = this.data.accounts.filter((a) => a.id !== id)
    delete this.data.secrets[id]
    this.persist()
    return this.data.accounts.length < before
  }
}
