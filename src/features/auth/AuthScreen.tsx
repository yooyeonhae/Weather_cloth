import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { supabase } from '@/data/supabaseClient'

type Mode = 'sign_in' | 'sign_up'

/**
 * 보호자(부모) 로그인/가입. 아이는 이 화면을 보지 않는다 — 부모 계정에 연결된 홈 화면만 본다
 * (CLAUDE.md 사용자 구조).
 */
export function AuthScreen() {
  const [mode, setMode] = useState<Mode>('sign_in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [signUpDone, setSignUpDone] = useState(false)

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)
    try {
      if (mode === 'sign_in') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      } else {
        const { error } = await supabase.auth.signUp({ email, password })
        if (error) throw error
        setSignUpDone(true)
      }
    } catch {
      setError(
        mode === 'sign_in'
          ? '로그인하지 못했습니다. 이메일과 비밀번호를 확인해주세요.'
          : '가입하지 못했습니다. 이미 등록된 이메일이거나 비밀번호가 너무 짧을 수 있습니다.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  if (signUpDone) {
    return (
      <main className="screen screen--parent">
        <h1 className="screen__title">가입 완료</h1>
        <p className="screen__lead">이제 로그인해서 시작할 수 있습니다.</p>
        <Button
          onClick={() => {
            setSignUpDone(false)
            setMode('sign_in')
          }}
        >
          로그인하러 가기
        </Button>
      </main>
    )
  }

  return (
    <main className="screen screen--parent">
      <h1 className="screen__title">{mode === 'sign_in' ? '로그인' : '보호자 계정 만들기'}</h1>
      <p className="screen__lead">
        {mode === 'sign_in'
          ? '가입할 때 쓴 이메일과 비밀번호로 로그인하세요.'
          : '아이 옷장을 등록하려면 보호자 계정이 필요합니다.'}
      </p>

      <form className="form" onSubmit={handleSubmit}>
        <label className="field">
          <span className="field__label">이메일</span>
          <input
            className="field__input"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>

        <label className="field">
          <span className="field__label">비밀번호</span>
          <input
            className="field__input"
            type="password"
            required
            minLength={6}
            autoComplete={mode === 'sign_in' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {mode === 'sign_up' && <span className="field__hint">6자 이상으로 만들어주세요.</span>}
        </label>

        {error && <p className="alert alert--error">{error}</p>}

        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? '처리 중…' : mode === 'sign_in' ? '로그인' : '가입하기'}
        </Button>
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            setError(null)
            setMode(mode === 'sign_in' ? 'sign_up' : 'sign_in')
          }}
        >
          {mode === 'sign_in' ? '계정이 없나요? 가입하기' : '이미 계정이 있나요? 로그인'}
        </Button>
      </form>
    </main>
  )
}
