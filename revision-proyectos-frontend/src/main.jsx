import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { Toaster } from 'react-hot-toast'
import App from '@/App'
import ErrorBoundary from '@/components/common/ErrorBoundary'
import { AuthProvider } from '@/context/AuthContext'
import { AyudaProvider } from '@/context/AyudaContext'
import { SistemaProvider } from '@/context/SistemaContext'
import { TemaProvider } from '@/context/TemaContext'
import ArranqueSistema from '@/views/Errores/ArranqueSistema'
// Tipografias incluidas en el proyecto (archivos locales; se elige una en Configuracion > Apariencia).
import '@fontsource-variable/inter'
import '@fontsource-variable/source-sans-3'
import '@fontsource-variable/nunito-sans'
import '@/index.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <SistemaProvider>
          <ArranqueSistema>
            <AuthProvider>
              <TemaProvider>
                <AyudaProvider>
                  <App />
                </AyudaProvider>
              </TemaProvider>
            </AuthProvider>
          </ArranqueSistema>
        </SistemaProvider>
      </BrowserRouter>
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 4500,
          className: '!text-xs !rounded-lg dark:!bg-slate-800 dark:!text-slate-100',
          style: { maxWidth: 420 },
        }}
      />
    </ErrorBoundary>
  </StrictMode>,
)
