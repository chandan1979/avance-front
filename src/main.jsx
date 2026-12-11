import { createRoot } from 'react-dom/client'
import App from './app/App'
import ErrorBoundary from './app/ErrorBoundary'
import { ToastProvider } from './shared/components/Toast/ToastProvider'
import './styles/index.css'

createRoot(document.getElementById('root')).render(
  <ErrorBoundary>
    <ToastProvider>
      <App />
    </ToastProvider>
  </ErrorBoundary>,
)
