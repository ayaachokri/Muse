import { describe, expect, it } from 'vitest'
import { CLOSE_ACK_TIMEOUT_MS, CloseGuard } from '../../src/main/closeGuard'

/** A guard wired to recording fakes, with a manual clock. */
function setup(opts: { pageGone?: boolean; confirmAnyway?: boolean } = {}) {
  const calls = { ask: 0, close: 0, confirm: 0 }
  const timers: { run: () => void; ms: number; cancelled: boolean }[] = []
  const state = { pageGone: opts.pageGone ?? false, confirmAnyway: opts.confirmAnyway ?? true }
  const guard = new CloseGuard({
    askPage: () => void calls.ask++,
    closeWindow: () => void calls.close++,
    confirmCloseAnyway: () => {
      calls.confirm++
      return state.confirmAnyway
    },
    isPageGone: () => state.pageGone,
    schedule: (run, ms) => {
      const t = { run, ms, cancelled: false }
      timers.push(t)
      return t
    },
    cancel: (h) => {
      ;(h as (typeof timers)[number]).cancelled = true
    }
  })
  /** Fire every timer that has not been cancelled (i.e. "enough time passed"). */
  const elapse = () => timers.filter((t) => !t.cancelled).forEach((t) => t.run())
  return { guard, calls, timers, state, elapse }
}

describe('CloseGuard', () => {
  it('lets a clean window close immediately and asks nobody', () => {
    const { guard, calls } = setup()
    expect(guard.shouldAllowClose()).toBe(true)
    expect(calls).toEqual({ ask: 0, close: 0, confirm: 0 })
  })

  it('holds the close back when there are unsaved changes and asks the page once', () => {
    const { guard, calls, timers } = setup()
    guard.setDirty(true)
    expect(guard.shouldAllowClose()).toBe(false)
    expect(calls.ask).toBe(1)
    expect(timers).toHaveLength(1)
    expect(timers[0]?.ms).toBe(CLOSE_ACK_TIMEOUT_MS)
  })

  it('ignores repeated close clicks while the prompt is up', () => {
    const { guard, calls } = setup()
    guard.setDirty(true)
    guard.shouldAllowClose()
    expect(guard.shouldAllowClose()).toBe(false)
    expect(guard.shouldAllowClose()).toBe(false)
    expect(calls.ask).toBe(1)
  })

  it('closes for real when the page answers "close", and lets that close through', () => {
    const { guard, calls, timers } = setup()
    guard.setDirty(true)
    guard.shouldAllowClose()
    guard.respond('close')
    expect(calls.close).toBe(1)
    expect(timers[0]?.cancelled).toBe(true)
    expect(guard.shouldAllowClose()).toBe(true) // the close the guard itself triggered
  })

  it('stays open when the page answers "cancel", and asks again next time', () => {
    const { guard, calls, timers } = setup()
    guard.setDirty(true)
    guard.shouldAllowClose()
    guard.respond('cancel')
    expect(calls.close).toBe(0)
    expect(timers[0]?.cancelled).toBe(true)
    expect(guard.shouldAllowClose()).toBe(false)
    expect(calls.ask).toBe(2)
  })

  it('stops the watchdog once the page says it is showing its prompt', () => {
    const { guard, calls, timers, elapse } = setup()
    guard.setDirty(true)
    guard.shouldAllowClose()
    guard.respond('showing')
    expect(timers[0]?.cancelled).toBe(true)
    elapse()
    expect(calls.confirm).toBe(0)
    expect(calls.close).toBe(0)
    // and the person's later choice still works
    guard.respond('close')
    expect(calls.close).toBe(1)
  })

  it('never traps the person: a silent page leads to a native question', () => {
    const { guard, calls, elapse } = setup({ confirmAnyway: true })
    guard.setDirty(true)
    guard.shouldAllowClose()
    elapse()
    expect(calls.confirm).toBe(1)
    expect(calls.close).toBe(1)
    expect(guard.shouldAllowClose()).toBe(true)
  })

  it('keeps the window open if the person picks "keep waiting", and can ask again', () => {
    const { guard, calls, elapse } = setup({ confirmAnyway: false })
    guard.setDirty(true)
    guard.shouldAllowClose()
    elapse()
    expect(calls.confirm).toBe(1)
    expect(calls.close).toBe(0)
    expect(guard.shouldAllowClose()).toBe(false)
    expect(calls.ask).toBe(2)
  })

  it('does not fire the watchdog after the page answered', () => {
    const { guard, calls, elapse } = setup()
    guard.setDirty(true)
    guard.shouldAllowClose()
    guard.respond('cancel')
    elapse()
    expect(calls.confirm).toBe(0)
  })

  it('ignores an unsolicited answer: a page cannot close the window by itself', () => {
    const { guard, calls } = setup()
    guard.setDirty(true)
    guard.respond('close')
    expect(calls.close).toBe(0)
    expect(guard.shouldAllowClose()).toBe(false) // still protected
  })

  it('ignores an unsolicited answer even when nothing is unsaved', () => {
    const { guard, calls } = setup()
    guard.respond('close')
    guard.respond('showing')
    guard.respond('cancel')
    expect(calls).toEqual({ ask: 0, close: 0, confirm: 0 })
  })

  it('lets a window close when its page has crashed, even with unsaved changes', () => {
    const { guard, calls } = setup({ pageGone: true })
    guard.setDirty(true)
    expect(guard.shouldAllowClose()).toBe(true)
    expect(calls.ask).toBe(0)
  })

  it('lets a window close once changes were saved', () => {
    const { guard, calls } = setup()
    guard.setDirty(true)
    guard.setDirty(false)
    expect(guard.shouldAllowClose()).toBe(true)
    expect(calls.ask).toBe(0)
  })
})
