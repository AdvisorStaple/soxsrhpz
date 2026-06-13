import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type {
  AddAccountInput,
  AccountStatus,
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
  VerificationCode
} from '../shared/types'
import type {
  ConnectRequest,
  ConnectorDescriptor,
  IdentityAccount,
  IdentityProgressEvent,
  LivenessCheckRequest,
  LivenessResult
} from '../shared/identity'

const CH = {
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
  provisionProgress: 'provision:progress',
  identityConnectors: 'identity:connectors',
  identityList: 'identity:list',
  identityConnect: 'identity:connect',
  identityCheck: 'identity:check',
  identityRemove: 'identity:remove',
  identityProgress: 'identity:progress'
} as const

const api = {
  accounts: {
    list: (): Promise<IpcResult<MailAccount[]>> => ipcRenderer.invoke(CH.accountsList),
    add: (input: AddAccountInput): Promise<IpcResult<MailAccount>> =>
      ipcRenderer.invoke(CH.accountsAdd, input),
    update: (id: string, patch: Partial<AddAccountInput>): Promise<IpcResult<MailAccount>> =>
      ipcRenderer.invoke(CH.accountsUpdate, id, patch),
    remove: (id: string): Promise<IpcResult<boolean>> => ipcRenderer.invoke(CH.accountsRemove, id),
    setStatus: (id: string, status: AccountStatus): Promise<IpcResult<MailAccount>> =>
      ipcRenderer.invoke(CH.accountsSetStatus, id, status),
    batchImport: (req: BatchImportRequest): Promise<IpcResult<BatchImportResult>> =>
      ipcRenderer.invoke(CH.accountsBatchImport, req),
    batchRemove: (ids: string[]): Promise<IpcResult<number>> =>
      ipcRenderer.invoke(CH.accountsBatchRemove, ids),
    export: (): Promise<IpcResult<string>> => ipcRenderer.invoke(CH.accountsExport)
  },
  mail: {
    test: (id: string): Promise<IpcResult<ConnectionTestResult>> =>
      ipcRenderer.invoke(CH.mailTest, id),
    listMessages: (
      id: string,
      folder = 'INBOX',
      limit = 30
    ): Promise<IpcResult<MessageSummary[]>> =>
      ipcRenderer.invoke(CH.mailListMessages, id, folder, limit),
    getMessage: (id: string, folder: string, uid: number): Promise<IpcResult<MessageDetail>> =>
      ipcRenderer.invoke(CH.mailGetMessage, id, folder, uid),
    send: (id: string, mail: SendMailInput): Promise<IpcResult<string>> =>
      ipcRenderer.invoke(CH.mailSend, id, mail)
  },
  graph: {
    listMessages: (id: string, limit = 30): Promise<IpcResult<GraphMessage[]>> =>
      ipcRenderer.invoke(CH.graphListMessages, id, limit),
    getMessage: (id: string, messageId: string): Promise<IpcResult<GraphMessage>> =>
      ipcRenderer.invoke(CH.graphGetMessage, id, messageId),
    sendMail: (id: string, mail: SendMailInput): Promise<IpcResult<void>> =>
      ipcRenderer.invoke(CH.graphSendMail, id, mail),
    getCode: (id: string): Promise<IpcResult<VerificationCode | null>> =>
      ipcRenderer.invoke(CH.graphGetCode, id),
    batchGetCodes: (ids: string[]): Promise<IpcResult<VerificationCode[]>> =>
      ipcRenderer.invoke(CH.graphBatchGetCodes, ids)
  },
  groups: {
    list: (): Promise<IpcResult<GroupInfo[]>> => ipcRenderer.invoke(CH.groupsList),
    set: (ids: string[], group: string): Promise<IpcResult<number>> =>
      ipcRenderer.invoke(CH.groupsSet, ids, group),
    delete: (groupName: string): Promise<IpcResult<number>> =>
      ipcRenderer.invoke(CH.groupsDelete, groupName)
  },
  apiPort: (): Promise<IpcResult<number>> => ipcRenderer.invoke(CH.apiPort),
  provision: {
    providers: (): Promise<IpcResult<ProviderDescriptor[]>> =>
      ipcRenderer.invoke(CH.provisionProviders),
    run: (req: ProvisionRequest): Promise<IpcResult<ProvisionItemResult[]>> =>
      ipcRenderer.invoke(CH.provisionRun, req),
    onProgress: (cb: (e: JobProgressEvent) => void): (() => void) => {
      const listener = (_: unknown, payload: JobProgressEvent): void => cb(payload)
      ipcRenderer.on(CH.provisionProgress, listener)
      return () => ipcRenderer.removeListener(CH.provisionProgress, listener)
    }
  },
  identity: {
    connectors: (): Promise<IpcResult<ConnectorDescriptor[]>> =>
      ipcRenderer.invoke(CH.identityConnectors),
    list: (): Promise<IpcResult<IdentityAccount[]>> => ipcRenderer.invoke(CH.identityList),
    connect: (req: ConnectRequest): Promise<IpcResult<IdentityAccount>> =>
      ipcRenderer.invoke(CH.identityConnect, req),
    check: (req: LivenessCheckRequest): Promise<IpcResult<LivenessResult[]>> =>
      ipcRenderer.invoke(CH.identityCheck, req),
    remove: (id: string): Promise<IpcResult<boolean>> => ipcRenderer.invoke(CH.identityRemove, id),
    onProgress: (cb: (e: IdentityProgressEvent) => void): (() => void) => {
      const listener = (_: unknown, payload: IdentityProgressEvent): void => cb(payload)
      ipcRenderer.on(CH.identityProgress, listener)
      return () => ipcRenderer.removeListener(CH.identityProgress, listener)
    }
  }
}

export type MailManagerApi = typeof api

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
