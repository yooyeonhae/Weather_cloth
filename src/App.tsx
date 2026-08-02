import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppNav } from '@/components/AppNav'
import { AuthScreen } from '@/features/auth/AuthScreen'
import { useSession } from '@/features/auth/session'
import { ClosetScreen } from '@/features/closet/ClosetScreen'
import { ClothingFormScreen } from '@/features/closet/ClothingFormScreen'
import { HomeScreen } from '@/features/recommendation/HomeScreen'
import { SettingsScreen } from '@/features/settings/SettingsScreen'
import { useSettings } from '@/features/settings/queries'

/**
 * Supabase 기반 구성: 보호자 로그인 → (아이 이름 없으면 온보딩) → 실제 화면.
 * 아이는 로그인하지 않는다 — 부모 계정에 연결된 홈 화면만 본다(CLAUDE.md 사용자 구조).
 */
export default function App() {
  return (
    <BrowserRouter>
      <AppGate />
    </BrowserRouter>
  )
}

/** 세션 유무로 로그인/앱을 가른다. 같은 브라우저에서 다른 보호자로 로그인하면
 *  이전 사용자의 옷장/설정이 잠깐이라도 보이지 않도록 쿼리 캐시를 비운다. */
function AppGate() {
  const { session, isPending } = useSession()
  const queryClient = useQueryClient()
  const previousUserId = useRef<string | null>(null)

  useEffect(() => {
    const userId = session?.user.id ?? null
    if (previousUserId.current !== null && previousUserId.current !== userId) {
      queryClient.clear()
    }
    previousUserId.current = userId
  }, [session, queryClient])

  if (isPending) return <Loading />
  if (!session) return <AuthScreen />

  return <AppRoutes />
}

function AppRoutes() {
  const { data: settings, isPending, isError } = useSettings()

  if (isPending) return <Loading />
  if (isError) return <DataError />
  // 아이가 한 명도 없으면 온보딩부터(다자녀 프로필, CLAUDE.md 도메인 규칙). 그 다음 화면들은
  // 최소 한 명은 있다는 전제로 짜여 있다.
  if (!settings || settings.children.length === 0) return <SettingsScreen mode="onboarding" />

  // 활성 자녀가 아직 지정 안 됐으면(예: 방금 첫 아이를 추가한 직후) 첫 번째 자녀로 폴백한다.
  // 바로 위에서 children.length === 0인 경우를 이미 걸러냈으므로 children[0]은 항상 존재한다.
  const activeChild = settings.children.find((child) => child.id === settings.activeChildId) ?? settings.children[0]!

  return (
    <>
      <Routes>
        <Route
          path="/"
          element={<HomeScreen childId={activeChild.id} childNickname={activeChild.nickname} lat={settings.lat} lon={settings.lon} />}
        />
        <Route path="/closet" element={<ClosetScreen childId={activeChild.id} childNickname={activeChild.nickname} />} />
        <Route path="/closet/new" element={<ClothingFormScreen childId={activeChild.id} />} />
        <Route path="/settings" element={<SettingsScreen mode="edit" />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <AppNav />
    </>
  )
}

function Loading() {
  return (
    <main className="screen">
      <p className="screen__lead">잠시만요…</p>
    </main>
  )
}

function DataError() {
  return (
    <main className="screen screen--parent">
      <h1 className="screen__title">불러오지 못했습니다</h1>
      <p className="screen__lead">네트워크 연결을 확인하고 화면을 새로 열어주세요.</p>
    </main>
  )
}
