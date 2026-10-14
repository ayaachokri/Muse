import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router'
import { App } from './app/App'
import { ThemeProvider, applyCachedTheme } from './app/ThemeProvider'
import './design-system/fonts.css'
import './design-system/tokens.css'
import './design-system/base.css'

applyCachedTheme()

const root = document.getElementById('root')
if (!root) throw new Error('Root element missing')
createRoot(root).render(
  <StrictMode>
    <ThemeProvider>
      <HashRouter>
        <App />
      </HashRouter>
    </ThemeProvider>
  </StrictMode>
)
