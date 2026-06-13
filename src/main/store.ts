import { app, safeStorage } from 'electron'
import { join } from 'path'
import { randomUUID } from 'crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import type {
  AddAccountInput,
  MailAccount,
  AccountStatus,
  BatchImportItem,
  BatchImportResult,
  GroupInfo
} from '../shared/types'

interface StoredSecret {
  // base64 of safeStorage-encrypted bytes, or base64 of plain utf8 when
  // encryption is unavailable (clearly flagged).
  value: string
  encrypted: boolean
}

export interface SecretData {
  password: string
  refreshToken?: string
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
    this.migrateAccounts()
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

  /** Migrate old accounts that don't have authType/group fields */
  private migrateAccounts(): void {
    let changed = false
    for (const acc of this.data.accounts) {
      if (!acc.authType) {
        acc.authType = 'password'
        changed = true
      }
      if (!acc.group) {
        acc.group = '默认分组'
        changed = true
      }
    }
    if (changed) this.persist()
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

  private decryptRaw(accountId: string): string | null {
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

  getSecret(accountId: string): string | null {
    const raw = this.decryptRaw(accountId)
    if (!raw) return null
    try {
      const data = JSON.parse(raw)
      if (typeof data === 'object' && data !== null && 'password' in data) {
        return (data as SecretData).password
      }
      return raw
    } catch {
      return raw
    }
  }

  getSecretData(accountId: string): SecretData | null {
    const raw = this.decryptRaw(accountId)
    if (!raw) return null
    try {
      const data = JSON.parse(raw)
      if (typeof data === 'object' && data !== null && 'password' in data) {
        return data as SecretData
      }
      return { password: raw }
    } catch {
      return { password: raw }
    }
  }

  updateRefreshToken(accountId: string, newRefreshToken: string): void {
    const existing = this.getSecretData(accountId)
    if (!existing) return
    const secretData: SecretData = {
      password: existing.password,
      refreshToken: newRefreshToken
    }
    this.data.secrets[accountId] = this.encrypt(JSON.stringify(secretData))
    this.persist()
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
    const authType = input.authType ?? 'password'
    const account: MailAccount = {
      id: randomUUID(),
      displayName: input.displayName || input.email,
      email: input.email,
      username: input.username || input.email,
      providerKind: input.providerKind,
      authType,
      imap: input.imap,
      smtp: input.smtp,
      status: 'active',
      tags: input.tags ?? [],
      group: input.group ?? '默认分组',
      createdAt: now,
      updatedAt: now,
      notes: input.notes,
      hasSecret: Boolean(input.password),
      clientId: input.clientId
    }
    this.data.accounts.push(account)
    if (input.password) {
      if (authType === 'oauth' && input.refreshToken) {
        const secretData: SecretData = {
          password: input.password,
          refreshToken: input.refreshToken
        }
        this.data.secrets[account.id] = this.encrypt(JSON.stringify(secretData))
      } else {
        this.data.secrets[account.id] = this.encrypt(input.password)
      }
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
    if (patch.group !== undefined) acc.group = patch.group
    if (patch.password) {
      if (acc.authType === 'oauth' && patch.refreshToken) {
        const secretData: SecretData = {
          password: patch.password,
          refreshToken: patch.refreshToken
        }
        this.data.secrets[id] = this.encrypt(JSON.stringify(secretData))
      } else {
        this.data.secrets[id] = this.encrypt(patch.password)
      }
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

  // ---- Batch import ----

  batchImport(
    items: BatchImportItem[],
    group: string,
    mode: 'append' | 'override'
  ): BatchImportResult {
    if (mode === 'override') {
      // Remove all existing accounts
      for (const acc of this.data.accounts) {
        delete this.data.secrets[acc.id]
      }
      this.data.accounts = []
    }

    const result: BatchImportResult = {
      total: items.length,
      success: 0,
      failed: 0,
      errors: []
    }

    for (const item of items) {
      try {
        if (!item.email || !item.clientId || !item.refreshToken) {
          throw new Error('Missing required fields')
        }
        // Check for duplicates in append mode
        if (mode === 'append') {
          const existing = this.data.accounts.find(
            (a) => a.email.toLowerCase() === item.email.toLowerCase() && a.status !== 'deleted'
          )
          if (existing) {
            // Update existing account's tokens
            const secretData: SecretData = {
              password: item.password,
              refreshToken: item.refreshToken
            }
            this.data.secrets[existing.id] = this.encrypt(JSON.stringify(secretData))
            existing.clientId = item.clientId
            existing.updatedAt = Date.now()
            result.success++
            continue
          }
        }

        this.add({
          displayName: item.email,
          email: item.email,
          username: item.email,
          password: item.password,
          providerKind: 'microsoft-graph',
          authType: 'oauth',
          imap: { host: 'outlook.office365.com', port: 993, secure: true },
          smtp: { host: 'smtp.office365.com', port: 587, secure: false },
          group,
          clientId: item.clientId,
          refreshToken: item.refreshToken
        })
        result.success++
      } catch (err) {
        result.failed++
        result.errors.push({
          email: item.email || '(unknown)',
          error: err instanceof Error ? err.message : String(err)
        })
      }
    }

    this.persist()
    return result
  }

  // ---- Group management ----

  listGroups(): GroupInfo[] {
    const groups = new Map<string, number>()
    for (const acc of this.data.accounts) {
      if (acc.status === 'deleted') continue
      const g = acc.group || '默认分组'
      groups.set(g, (groups.get(g) ?? 0) + 1)
    }
    // Ensure default group is always listed
    if (!groups.has('默认分组')) groups.set('默认分组', 0)
    return Array.from(groups.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => {
        if (a.name === '默认分组') return -1
        if (b.name === '默认分组') return 1
        return a.name.localeCompare(b.name)
      })
  }

  setGroup(ids: string[], group: string): number {
    let count = 0
    for (const id of ids) {
      const acc = this.get(id)
      if (acc) {
        acc.group = group
        acc.updatedAt = Date.now()
        count++
      }
    }
    if (count > 0) this.persist()
    return count
  }

  deleteGroup(groupName: string): number {
    let count = 0
    for (const acc of this.data.accounts) {
      if (acc.group === groupName) {
        acc.group = '默认分组'
        count++
      }
    }
    if (count > 0) this.persist()
    return count
  }

  batchRemove(ids: string[]): number {
    let count = 0
    for (const id of ids) {
      if (this.remove(id)) count++
    }
    return count
  }

  exportAccounts(): string {
    const lines: string[] = []
    for (const acc of this.data.accounts) {
      if (acc.status === 'deleted') continue
      if (acc.authType === 'oauth') {
        const secretData = this.getSecretData(acc.id)
        if (secretData) {
          lines.push(
            `${acc.email}----${secretData.password}----${acc.clientId ?? ''}----${secretData.refreshToken ?? ''}`
          )
        }
      } else {
        const password = this.getSecret(acc.id) ?? ''
        lines.push(`${acc.email}----${password}`)
      }
    }
    return lines.join('\n')
  }
}
