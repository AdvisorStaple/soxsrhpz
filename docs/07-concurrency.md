# 7. Concurrency

Batch provisioning is powered by `src/main/concurrency.ts`.

## API

```ts
runBatch<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
  onProgress: (p: BatchProgress<R>) => void
): Promise<BatchItemResult<R>[]>
```

- Runs `worker` over `items` with at most `concurrency` in flight.
- After each item finishes (success or failure) it emits a progress snapshot:
  `{ jobId, total, completed, succeeded, failed, lastResult, done }`.
- Returns an **ordered** array of `BatchItemResult<R>` =
  `{ index, ok, value? , error? }` (order matches `items`, regardless of
  completion order).
- A failing item is captured as `{ ok: false, error }` and does **not** abort
  the batch.

## The pool (`runPool`)

```ts
async function runPool<T>(tasks: (() => Promise<T>)[], concurrency: number) {
  const limit = Math.max(1, Math.min(concurrency || 1, 20))
  let cursor = 0
  const workers = Array.from({ length: Math.min(limit, tasks.length) }, async () => {
    while (cursor < tasks.length) await tasks[cursor++]()
  })
  await Promise.all(workers)
}
```

- Concurrency is clamped to **1..20**.
- Implemented locally **on purpose**: the previous `p-limit` dependency is
  ESM-only and threw `pLimit is not a function` inside the CommonJS main-process
  bundle. The local pool removes that ESM/CJS hazard. (See the
  [Testing](./10-testing.md) notes.)

## Wiring to the UI

`CH.provisionRun` passes each row's `provider.createAccount` as the worker and
forwards every `BatchProgress` to the renderer on `CH.provisionProgress`.
`ProvisionView` subscribes via `api.provision.onProgress` and renders the live
progress bar + per-row results.
