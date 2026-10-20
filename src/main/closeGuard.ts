import type { CloseDecision } from '@shared/model/windowClose'

/** How long the page has to say it is showing its prompt before we assume it is stuck. */
export const CLOSE_ACK_TIMEOUT_MS = 4000

export interface CloseGuardPorts {
  /** Ask the page to show its "unsaved changes" prompt. */
  askPage(): void
  /** Close the window for real. The guard lets that second close attempt through. */
  closeWindow(): void
  /** The page is gone or silent: ask the person natively. `true` = close anyway. */
  confirmCloseAnyway(): boolean
  /** The page process crashed or was destroyed: nothing is left to ask. */
  isPageGone(): boolean
  schedule(run: () => void, ms: number): unknown
  cancel(handle: unknown): void
}

/**
 * Decides what happens when the person tries to close the window.
 * Pure logic with injected ports, so every path is unit-tested without Electron.
 *
 *   clean page             → close at once
 *   unsaved changes        → hold the close, ask the page to show its prompt
 *   page says "close"      → close for real
 *   page says "cancel"     → stay open
 *   page never answers     → after a few seconds, ask natively instead of trapping the person
 */
export class CloseGuard {
  private dirty = false
  private asking = false
  private approved = false
  private timer: unknown = null
  private readonly ports: CloseGuardPorts

  constructor(ports: CloseGuardPorts) {
    this.ports = ports
  }

  setDirty(dirty: boolean): void {
    this.dirty = dirty
  }

  /** Called from the window's 'close' event. `false` means: prevent this close. */
  shouldAllowClose(): boolean {
    if (this.approved) return true
    if (!this.dirty || this.ports.isPageGone()) return true
    if (this.asking) return false // a prompt is already up; ignore repeated clicks
    this.asking = true
    this.ports.askPage()
    this.timer = this.ports.schedule(() => this.pageStayedSilent(), CLOSE_ACK_TIMEOUT_MS)
    return false
  }

  /** The page's answer. Unsolicited answers are ignored: a page cannot close the window by itself. */
  respond(decision: CloseDecision): void {
    if (!this.asking) return
    if (decision === 'showing') {
      this.clearTimer() // the page is alive and waiting for the person
      return
    }
    this.clearTimer()
    this.asking = false
    if (decision === 'close') {
      this.approved = true
      this.ports.closeWindow()
    }
  }

  private pageStayedSilent(): void {
    this.timer = null
    if (!this.asking) return
    if (this.ports.confirmCloseAnyway()) {
      this.asking = false
      this.approved = true
      this.ports.closeWindow()
    } else {
      this.asking = false
    }
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      this.ports.cancel(this.timer)
      this.timer = null
    }
  }
}
