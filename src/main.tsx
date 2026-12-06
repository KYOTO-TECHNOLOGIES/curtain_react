import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Provider } from 'react-redux'
import { store } from './store'
import './index.css'
import App from './App.tsx'


const queryClient = new QueryClient()
let cachedUserId = store.getState().auth.user?.id
store.subscribe(() => {
  const nextUserId = store.getState().auth.user?.id
  if (nextUserId !== cachedUserId) {
    queryClient.clear()
    cachedUserId = nextUserId
  }
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </Provider>
  </StrictMode>,
)
