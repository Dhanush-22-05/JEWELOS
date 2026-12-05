import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import './index.css'
import App from './App.tsx'
import { AuthProvider } from './store/AuthContext.tsx'
import { BranchProvider } from './store/BranchContext.tsx'
import { ThemeProvider } from './store/ThemeContext.tsx'
import { NotificationProvider } from './store/NotificationContext.tsx'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="system" storageKey="jewelos-ui-theme">
        <AuthProvider>
          <BranchProvider>
            <NotificationProvider>
              <App />
              <Toaster position="top-right" richColors />
            </NotificationProvider>
          </BranchProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  </StrictMode>,
)
