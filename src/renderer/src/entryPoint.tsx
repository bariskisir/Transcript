import './styles/global.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { createRendererLogger } from './services/RendererLogger'

const logger = createRendererLogger('EntryPoint')

window.addEventListener('error', (event) => {
  logger.error('Unhandled renderer error.', event.error ?? event.message)
})

window.addEventListener('unhandledrejection', (event) => {
  logger.error('Unhandled renderer promise rejection.', event.reason)
})

const rootElement = document.getElementById('root')
if (rootElement) {
  createRoot(rootElement).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
