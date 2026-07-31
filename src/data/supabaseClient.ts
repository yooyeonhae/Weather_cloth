import { createClient } from '@supabase/supabase-js'

/**
 * Supabase client 싱글턴. 이 모듈 밖에서 createClient를 다시 호출하지 않는다 —
 * repository.ts와 인증 훅(features/auth)만 이 client를 가져다 쓴다.
 */

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !anonKey) {
  throw new Error(
    'VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY가 설정되지 않았습니다. .env.example을 참고해 .env를 만들어주세요.',
  )
}

export const supabase = createClient(url, anonKey)
