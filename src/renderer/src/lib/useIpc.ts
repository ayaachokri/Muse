import { useEffect, useState } from 'react'
import type { IpcResult } from '@shared/ipc/result'

export type Loaded<T> = { state: 'loading' } | { state: 'done'; result: IpcResult<T> }

/** Calls a window.muse method and tracks its state. Re-runs when `nonce` changes. */
export function useIpc<T>(call: () => Promise<IpcResult<T>>, nonce = 0): Loaded<T> {
  const [value, setValue] = useState<Loaded<T>>({ state: 'loading' })
  useEffect(() => {
    let cancelled = false
    call()
      .then((result) => !cancelled && setValue({ state: 'done', result }))
      .catch(
        () =>
          !cancelled &&
          setValue({
            state: 'done',
            result: { ok: false, error: { code: 'INTERNAL', message: 'Bridge call failed.' } }
          })
      )
    return () => {
      cancelled = true
    }
  }, [call, nonce])
  return value
}
