import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { ErrorBoundary } from './app/ErrorScreen'
import { ThemeProvider, applyCachedTheme } from './app/ThemeProvider'
import { PresetsProvider } from './features/presets/PresetsProvider'
import './design-system/fonts.css'
import './design-system/tokens.css'
import './design-system/base.css'

applyCachedTheme()

const root = document.getElementById('root')
if (!root) throw new Error('Root element missing')
createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <ThemeProvider>
        <PresetsProvider>
          <App />
        </PresetsProvider>
      </ThemeProvider>
    </ErrorBoundary>
  </StrictMode>
)
