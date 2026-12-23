import { Component, type ReactNode } from 'react'

/** Shown instead of a blank window when a screen fails to draw. Saved pages are not affected. */
export function ErrorScreen() {
  return (
    <div role="alert" style={{ padding: 48, color: 'var(--ui-text)' }}>
      <h1>This screen ran into a problem</h1>
      <p>Your saved pages are safe. Go back to the start to carry on.</p>
      <button
        type="button"
        autoFocus
        onClick={() => {
          window.location.hash = '#/'
          window.location.reload()
        }}
      >
        Back to the start
      </button>
    </div>
  )
}

/** For failures outside the router (the providers around it). */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }
  override render(): ReactNode {
    return this.state.failed ? <ErrorScreen /> : this.props.children
  }
}
