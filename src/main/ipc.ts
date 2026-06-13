import { ipcMain, IpcMainInvokeEvent } from 'electron'
import type {
  AddAccountInput,
  ConnectionTestResult,
  IpcResult,
  JobProgressEvent,
  MailAccount,
  MessageDetail,
  MessageSummary,
  ProviderDescriptor,
  ProvisionItemResult,
  ProvisionRequest,
  SendMailInput,
  AccountStatus
} from '../shared/types'
import { AccountStore } from './store'
import { imapGetMessage, imapListMessages, imapVerify } from './mail/imap'
import { smtpSend, smtpVerify } from './mail/smtp'
import { getProvider, listProviderDescriptors } from './provisioning/registry'
import { runBatch } from './concurrency'

export const CH = {
  accountsList: 'accounts:list',
  accountsAdd: 'accounts:add',
  accountsUpdate: 'accounts:update',
  accountsRemove: 'accounts:remove',
  accountsSetStatus: 'accounts:setStatus',
  mailTest: 'mail:test',
  mailListMessages: 'mail:listMessages',
  mailGetMessage: 'mail:getMessage',
  mailSend: 'mail:send',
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

  ipcMain.handle(CH.mailTest, (_e, id: string) =>
    wrap<ConnectionTestResult>(async () => {
      const { account, password } = requireAccount(store, id)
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
