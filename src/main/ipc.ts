import { ipcMain, IpcMainInvokeEvent } from 'electron'
import type {
  AddAccountInput,
  BatchImportRequest,
  BatchImportResult,
  ConnectionTestResult,
  GraphMessage,
  GroupInfo,
  IpcResult,
  JobProgressEvent,
  MailAccount,
  MessageDetail,
  MessageSummary,
  ProviderDescriptor,
  ProvisionItemResult,
  ProvisionRequest,
  SendMailInput,
  VerificationCode,
  AccountStatus
} from '../shared/types'
import { AccountStore } from './store'
import { imapGetMessage, imapListMessages, imapVerify } from './mail/imap'
import { smtpSend, smtpVerify } from './mail/smtp'
import {
  graphListMessages,
  graphGetMessage,
  graphSendMail,
  graphVerifyConnection,
  setOnTokenRotated
} from './mail/graph'
import { extractCodesFromMessages } from './verification'
import { getProvider, listProviderDescriptors } from './provisioning/registry'
import { runBatch } from './concurrency'
import { getApiPort } from './api-server'

export const CH = {
  accountsList: 'accounts:list',
  accountsAdd: 'accounts:add',
  accountsUpdate: 'accounts:update',
  accountsRemove: 'accounts:remove',
  accountsSetStatus: 'accounts:setStatus',
  accountsBatchImport: 'accounts:batchImport',
  accountsBatchRemove: 'accounts:batchRemove',
  accountsExport: 'accounts:export',
  mailTest: 'mail:test',
  mailListMessages: 'mail:listMessages',
  mailGetMessage: 'mail:getMessage',
  mailSend: 'mail:send',
  graphListMessages: 'graph:listMessages',
  graphGetMessage: 'graph:getMessage',
  graphSendMail: 'graph:sendMail',
  graphGetCode: 'graph:getCode',
  graphBatchGetCodes: 'graph:batchGetCodes',
  groupsList: 'groups:list',
  groupsSet: 'groups:set',
  groupsDelete: 'groups:delete',
  apiPort: 'api:port',
  provisionProviders: 'provision:providers',
  provisionRun: 'provision:run',
  provisionProgress: 'provision:progress'
} as const

async function wrap<T>(fn: () => Promise<T> | T): Promise<IpcResult<T>> {
  try {
    return { ok: true, data: await fn() }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

function requireAccount(
  store: AccountStore,
  id: string
): { account: MailAccount; password: string } {
  const account = store.get(id)
  if (!account) throw new Error('Account not found')
  const password = store.getSecret(id)
  if (password === null) throw new Error('No stored credential for this account')
  return { account, password }
}

export function registerIpc(store: AccountStore): void {
  setOnTokenRotated((clientId, newToken) => {
    const account = store.list().find((a) => a.clientId === clientId)
    if (account) store.updateRefreshToken(account.id, newToken)
  })

  ipcMain.handle(CH.accountsList, () => wrap<MailAccount[]>(() => store.list()))

  ipcMain.handle(CH.accountsAdd, (_e, input: AddAccountInput) =>
    wrap<MailAccount>(() => store.add(input))
  )

  ipcMain.handle(CH.accountsUpdate, (_e, id: string, patch: Partial<AddAccountInput>) =>
    wrap<MailAccount | undefined>(() => store.update(id, patch))
  )

  ipcMain.handle(CH.accountsRemove, (_e, id: string) => wrap<boolean>(() => store.remove(id)))

  ipcMain.handle(CH.accountsSetStatus, (_e, id: string, status: AccountStatus) =>
    wrap<MailAccount | undefined>(() => store.setStatus(id, status))
  )

  ipcMain.handle(CH.accountsBatchImport, (_e, req: BatchImportRequest) =>
    wrap<BatchImportResult>(() => store.batchImport(req.items, req.group ?? '默认分组', req.mode))
  )

  ipcMain.handle(CH.accountsBatchRemove, (_e, ids: string[]) =>
    wrap<number>(() => store.batchRemove(ids))
  )

  ipcMain.handle(CH.accountsExport, () => wrap<string>(() => store.exportAccounts()))

  // ---- IMAP/SMTP mail operations ----

  ipcMain.handle(CH.mailTest, (_e, id: string) =>
    wrap<ConnectionTestResult>(async () => {
      const { account, password } = requireAccount(store, id)

      // For OAuth accounts, test via Graph API
      if (account.authType === 'oauth' && account.clientId) {
        const secretData = store.getSecretData(id)
        if (!secretData?.refreshToken) throw new Error('No refresh token')
        try {
          await graphVerifyConnection(account.clientId, secretData.refreshToken)
          return { imapOk: true, smtpOk: true }
        } catch (err) {
          const errMsg = err instanceof Error ? err.message : String(err)
          return { imapOk: false, smtpOk: false, imapError: errMsg, smtpError: errMsg }
        }
      }

      const result: ConnectionTestResult = { imapOk: false, smtpOk: false }
      try {
        await imapVerify({ config: account.imap, user: account.username, pass: password })
        result.imapOk = true
      } catch (err) {
        result.imapError = err instanceof Error ? err.message : String(err)
      }
      try {
        await smtpVerify({
          config: account.smtp,
          user: account.username,
          pass: password,
          fromEmail: account.email,
          fromName: account.displayName
        })
        result.smtpOk = true
      } catch (err) {
        result.smtpError = err instanceof Error ? err.message : String(err)
      }
      return result
    })
  )

  ipcMain.handle(CH.mailListMessages, (_e, id: string, folder: string, limit: number) =>
    wrap<MessageSummary[]>(async () => {
      const { account, password } = requireAccount(store, id)
      return imapListMessages(
        { config: account.imap, user: account.username, pass: password },
        folder,
        limit
      )
    })
  )

  ipcMain.handle(CH.mailGetMessage, (_e, id: string, folder: string, uid: number) =>
    wrap<MessageDetail>(async () => {
      const { account, password } = requireAccount(store, id)
      return imapGetMessage(
        { config: account.imap, user: account.username, pass: password },
        folder,
        uid
      )
    })
  )

  ipcMain.handle(CH.mailSend, (_e, id: string, mail: SendMailInput) =>
    wrap<string>(async () => {
      const { account, password } = requireAccount(store, id)

      // For OAuth accounts, send via Graph API
      if (account.authType === 'oauth' && account.clientId) {
        const secretData = store.getSecretData(id)
        if (!secretData?.refreshToken) throw new Error('No refresh token')
        await graphSendMail(account.clientId, secretData.refreshToken, mail)
        return 'sent-via-graph'
      }

      return smtpSend(
        {
          config: account.smtp,
          user: account.username,
          pass: password,
          fromEmail: account.email,
          fromName: account.displayName
        },
        mail
      )
    })
  )

  // ---- Graph API mail operations ----

  ipcMain.handle(CH.graphListMessages, (_e, id: string, limit: number) =>
    wrap<GraphMessage[]>(async () => {
      const account = store.get(id)
      if (!account) throw new Error('Account not found')
      if (account.authType !== 'oauth' || !account.clientId) {
        throw new Error('Account does not support Graph API')
      }
      const secretData = store.getSecretData(id)
      if (!secretData?.refreshToken) throw new Error('No refresh token')
      return graphListMessages(account.clientId, secretData.refreshToken, limit || 30)
    })
  )

  ipcMain.handle(CH.graphGetMessage, (_e, id: string, messageId: string) =>
    wrap<GraphMessage>(async () => {
      const account = store.get(id)
      if (!account) throw new Error('Account not found')
      if (account.authType !== 'oauth' || !account.clientId) {
        throw new Error('Account does not support Graph API')
      }
      const secretData = store.getSecretData(id)
      if (!secretData?.refreshToken) throw new Error('No refresh token')
      return graphGetMessage(account.clientId, secretData.refreshToken, messageId)
    })
  )

  ipcMain.handle(CH.graphSendMail, (_e, id: string, mail: SendMailInput) =>
    wrap<void>(async () => {
      const account = store.get(id)
      if (!account) throw new Error('Account not found')
      if (account.authType !== 'oauth' || !account.clientId) {
        throw new Error('Account does not support Graph API')
      }
      const secretData = store.getSecretData(id)
      if (!secretData?.refreshToken) throw new Error('No refresh token')
      await graphSendMail(account.clientId, secretData.refreshToken, mail)
    })
  )

  ipcMain.handle(CH.graphGetCode, (_e, id: string) =>
    wrap<VerificationCode | null>(async () => {
      const account = store.get(id)
      if (!account) throw new Error('Account not found')
      if (account.authType !== 'oauth' || !account.clientId) {
        throw new Error('Account does not support Graph API')
      }
      const secretData = store.getSecretData(id)
      if (!secretData?.refreshToken) throw new Error('No refresh token')
      const messages = await graphListMessages(account.clientId, secretData.refreshToken, 10)
      // Fetch full body for top messages to extract codes
      const fullMessages: GraphMessage[] = []
      for (const msg of messages.slice(0, 5)) {
        try {
          const full = await graphGetMessage(account.clientId, secretData.refreshToken, msg.id)
          fullMessages.push(full)
        } catch {
          fullMessages.push(msg)
        }
      }
      const codes = extractCodesFromMessages(account.email, fullMessages)
      return codes.length > 0 ? codes[0] : null
    })
  )

  ipcMain.handle(CH.graphBatchGetCodes, (_e, ids: string[]) =>
    wrap<VerificationCode[]>(async () => {
      const targetIds =
        ids.length > 0
          ? ids
          : store
              .list()
              .filter((a) => a.authType === 'oauth' && a.clientId)
              .map((a) => a.id)

      const codes: VerificationCode[] = []
      for (const id of targetIds) {
        try {
          const account = store.get(id)
          if (!account || account.authType !== 'oauth' || !account.clientId) continue
          const secretData = store.getSecretData(id)
          if (!secretData?.refreshToken) continue
          const messages = await graphListMessages(account.clientId, secretData.refreshToken, 5)
          const fullMessages: GraphMessage[] = []
          for (const msg of messages.slice(0, 3)) {
            try {
              const full = await graphGetMessage(account.clientId, secretData.refreshToken, msg.id)
              fullMessages.push(full)
            } catch {
              fullMessages.push(msg)
            }
          }
          const extracted = extractCodesFromMessages(account.email, fullMessages)
          if (extracted.length > 0) codes.push(extracted[0])
        } catch {
          // Skip failed accounts
        }
      }
      return codes
    })
  )

  // ---- Group management ----

  ipcMain.handle(CH.groupsList, () => wrap<GroupInfo[]>(() => store.listGroups()))

  ipcMain.handle(CH.groupsSet, (_e, ids: string[], group: string) =>
    wrap<number>(() => store.setGroup(ids, group))
  )

  ipcMain.handle(CH.groupsDelete, (_e, groupName: string) =>
    wrap<number>(() => store.deleteGroup(groupName))
  )

  ipcMain.handle(CH.apiPort, () => wrap<number>(() => getApiPort()))

  // ---- Provisioning ----

  ipcMain.handle(CH.provisionProviders, () =>
    wrap<ProviderDescriptor[]>(() => listProviderDescriptors())
  )

  ipcMain.handle(CH.provisionRun, (event: IpcMainInvokeEvent, req: ProvisionRequest) =>
    wrap<ProvisionItemResult[]>(async () => {
      const provider = getProvider(req.providerKind)
      const ctx = { config: req.config }
      await provider.validate(ctx)

      const itemResults = await runBatch(
        req.accounts,
        req.concurrency,
        async (spec, index): Promise<ProvisionItemResult> => {
          const provisioned = await provider.createAccount(ctx, spec)
          let importedAccountId: string | undefined
          if (req.importToStore && provisioned.importable) {
            importedAccountId = store.add(provisioned.importable).id
          }
          return { index, email: provisioned.email, ok: true, importedAccountId }
        },
        (p) => {
          const payload: JobProgressEvent = {
            jobId: p.jobId,
            total: p.total,
            completed: p.completed,
            succeeded: p.succeeded,
            failed: p.failed,
            done: p.done,
            lastResult: p.lastResult?.value ?? lastErr(p)
          }
          event.sender.send(CH.provisionProgress, payload)
        }
      )

      return itemResults.map((r, i) =>
        r.ok && r.value
          ? r.value
          : { index: i, email: String(req.accounts[i]?.email ?? ''), ok: false, error: r.error }
      )
    })
  )
}

function lastErr(p: {
  lastResult?: { index: number; ok: boolean; error?: string }
}): ProvisionItemResult | undefined {
  if (!p.lastResult || p.lastResult.ok) return undefined
  return { index: p.lastResult.index, email: '', ok: false, error: p.lastResult.error }
}
