import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import App from './App'
import './styles/global.css'

/**
 * staleTime을 넉넉히 두는 이유: 아침 등원 준비 시간에 추천 화면이 3초 안에 떠야 한다.
 * 재방문 시 네트워크를 기다리지 않고 캐시를 즉시 그린다(PRD 7장 성능 요구).
 */
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10 * 60 * 1000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('#root 를 찾을 수 없습니다.')

createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
)
