import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { ThemeProvider } from './lib/theme'
import { DataProvider } from './lib/data'
import { UIProvider } from './lib/ui'
import { WEB } from './lib/env'
import { installWebBackend } from './lib/webbackend'

if (WEB) {
  installWebBackend()
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js').catch(() => {})
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <DataProvider>
        <UIProvider>
          <App />
        </UIProvider>
      </DataProvider>
    </ThemeProvider>
  </StrictMode>,
)
