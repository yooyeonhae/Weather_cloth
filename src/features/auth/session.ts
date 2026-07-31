import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '@/data/supabaseClient'

interface SessionState {
  session: Session | null
  isPending: boolean
}

/** 현재 로그인 세션. 최초 1회 조회 후 Supabase Auth 이벤트(로그인/로그아웃/토큰 갱신)를 계속 구독한다. */
export function useSession(): SessionState {
  const [state, setState] = useState<SessionState>({ session: null, isPending: true })

  useEffect(() => {
    let active = true

    supabase.auth.getSession().then(({ data }) => {
      if (active) setState({ session: data.session, isPending: false })
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setState({ session, isPending: false })
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  return state
}
