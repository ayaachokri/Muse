import type { z } from 'zod'
import { contract, type Channel, type Req, type Res } from '@shared/ipc/contract'
import { fail, IpcException, ok, type IpcResult } from '@shared/ipc/result'

export interface DispatchContext {
  senderUrl: string | undefined
  isTrusted: (url: string | undefined) => boolean
  onError?: (channel: string, err: unknown) => void
}

export type Handler<C extends Channel> = (payload: Req<C>) => Promise<Res<C>> | Res<C>

/**
 * The validation pipeline every IPC call goes through (no Electron imports → unit-testable):
 *   1. sender must be our own renderer page        → FORBIDDEN
 *   2. request payload must match its Zod schema   → VALIDATION
 *   3. run the handler; an IpcException becomes its own safe error (NOT_FOUND, CONFLICT, …);
 *      any other exception never leaks              → INTERNAL (generic message)
 *   4. response must match its Zod schema          → INTERNAL
 */
export async function dispatch<C extends Channel>(
  channel: C,
  ctx: DispatchContext,
  raw: unknown,
  handler: Handler<C>
): Promise<IpcResult<Res<C>>> {
  if (!ctx.isTrusted(ctx.senderUrl)) return fail('FORBIDDEN', 'Request from untrusted origin.')

  const def = contract[channel]
  const reqSchema = def.req as unknown as z.ZodType<Req<C>>
  const resSchema = def.res as unknown as z.ZodType<Res<C>>

  const parsed = reqSchema.safeParse(raw)
  if (!parsed.success) {
    const detail = parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`)
    return fail('VALIDATION', `Invalid request: ${detail.join('; ')}`)
  }

  try {
    const result = await handler(parsed.data)
    const checked = resSchema.safeParse(result)
    if (!checked.success) {
      ctx.onError?.(channel, checked.error)
      return fail('INTERNAL', 'Internal error.')
    }
    return ok(checked.data)
  } catch (err) {
    if (err instanceof IpcException) return fail(err.code, err.message)
    ctx.onError?.(channel, err)
    return fail('INTERNAL', 'Internal error.')
  }
}
