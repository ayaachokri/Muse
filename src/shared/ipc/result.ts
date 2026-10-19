export type ErrorCode = 'VALIDATION' | 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT' | 'INTERNAL'

export interface IpcError {
  code: ErrorCode
  message: string
}

/** Every IPC call resolves to this envelope. The renderer never sees raw exceptions or stack traces. */
export type IpcResult<T> = { ok: true; data: T } | { ok: false; error: IpcError }

/**
 * Thrown by a handler to return a specific, safe error to the renderer (e.g. NOT_FOUND, CONFLICT).
 * The message is shown to the user, so only ever put text we wrote ourselves in it.
 * Any other exception is still reported as a generic INTERNAL error.
 */
export class IpcException extends Error {
  readonly code: ErrorCode

  constructor(code: ErrorCode, message: string) {
    super(message)
    this.name = 'IpcException'
    this.code = code
  }
}

export const ok = <T>(data: T): IpcResult<T> => ({ ok: true, data })

export const fail = (code: ErrorCode, message: string): IpcResult<never> => ({
  ok: false,
  error: { code, message }
})
