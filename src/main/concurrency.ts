import { randomUUID } from 'crypto'

/**
 * Minimal promise-pool: runs up to `concurrency` tasks at a time. Implemented
 * locally to avoid pulling in ESM-only deps that break the CommonJS main bundle.
 */
async function runPool<T>(tasks: (() => Promise<T>)[], concurrency: number): Promise<void> {
  const limit = Math.max(1, Math.min(concurrency || 1, 20))
  let cursor = 0
  const workers = Array.from({ length: Math.min(limit, tasks.length) }, async () => {
    while (cursor < tasks.length) {
      const current = cursor++
      await tasks[current]()
    }
  })
  await Promise.all(workers)
}

export interface BatchItemResult<R> {
  index: number
  ok: boolean
  value?: R
  error?: string
}

export interface BatchProgress<R> {
  jobId: string
  total: number
  completed: number
  succeeded: number
  failed: number
  lastResult?: BatchItemResult<R>
  done: boolean
}

/**
 * Runs `worker` over `items` with bounded concurrency, emitting a progress
 * event after each item completes. Failures are captured per-item so one bad
 * item does not abort the whole batch.
 */
export async function runBatch<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
  onProgress: (p: BatchProgress<R>) => void
): Promise<BatchItemResult<R>[]> {
  const jobId = randomUUID()
  const total = items.length
  let completed = 0
  let succeeded = 0
  let failed = 0
  const results: BatchItemResult<R>[] = new Array(total)

  const emit = (lastResult?: BatchItemResult<R>): void => {
    onProgress({
      jobId,
      total,
      completed,
      succeeded,
      failed,
      lastResult,
      done: completed === total
    })
  }

  emit()

  const tasks = items.map((item, index) => async (): Promise<void> => {
    let res: BatchItemResult<R>
    try {
      const value = await worker(item, index)
      res = { index, ok: true, value }
      succeeded++
    } catch (err) {
      res = { index, ok: false, error: err instanceof Error ? err.message : String(err) }
      failed++
    }
    completed++
    results[index] = res
    emit(res)
  })

  await runPool(tasks, concurrency)

  return results
}
