import type { IpcResult } from '../../shared/types'

export const api = window.api

/** Unwraps an IpcResult, throwing on error so callers can use try/catch. */
export async function call<T>(p: Promise<IpcResult<T>>): Promise<T> {
  const res = await p
  if (!res.ok) throw new Error(res.error || 'Unknown error')
  return res.data as T
}
