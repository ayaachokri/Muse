export type ErrorCode = 'VALIDATION' | 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT' | 'INTERNAL'

export interface IpcError {
  code: ErrorCode
  message: string
}

/** Every IPC call resolves to this envelope. The renderer never sees raw exceptions or stack traces. */
export type IpcResult<T> = { ok: true; data: T } | { ok: false; error: IpcError }

export const ok = <T>(data: T): IpcResult<T> => ({ ok: true, data })

export const fail = (code: ErrorCode, message: string): IpcResult<never> => ({
  ok: false,
  error: { code, message }
})
