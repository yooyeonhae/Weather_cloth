import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { supabase } from '@/data/supabaseClient'
import { useSaveSettings, useSettings } from './queries'

/**
 * 아이 이름 + 날씨 조회 기준 지역 (부모용 화면).
 * 최초 진입 시에는 온보딩으로, 이후에는 설정 화면으로 같은 화면을 쓴다.
 *
 * 지역을 여러 개 저장하는 즐겨찾기 기능은 PRD Should 항목이라 만들지 않는다. 여기서는 한 곳만.
 */
export function SettingsScreen({ mode }: { mode: 'onboarding' | 'edit' }) {
  const navigate = useNavigate()
  const { data: settings } = useSettings()
  const saveSettings = useSaveSettings()

  const [nickname, setNickname] = useState(settings?.childNickname ?? '')
  const [regionLabel, setRegionLabel] = useState(settings?.regionLabel ?? '집')
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(
    settings?.lat != null && settings?.lon != null ? { lat: settings.lat, lon: settings.lon } : null,
  )
  const [locating, setLocating] = useState(false)
  const [locationError, setLocationError] = useState<string | null>(null)

  function requestLocation() {
    if (!navigator.geolocation) {
      setLocationError('이 브라우저에서는 위치를 가져올 수 없습니다.')
      return
    }
    setLocating(true)
    setLocationError(null)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCoords({
          // 소수점 5자리(약 1m)까지만 보관. 그 이상 정밀도는 날씨 조회에 필요하지 않다.
          lat: Number(position.coords.latitude.toFixed(5)),
          lon: Number(position.coords.longitude.toFixed(5)),
        })
        setLocating(false)
      },
      () => {
        setLocationError('위치를 가져오지 못했습니다. 위치 권한을 허용했는지 확인해주세요.')
        setLocating(false)
      },
      { timeout: 8000 },
    )
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    saveSettings.mutate(
      {
        childNickname: nickname.trim(),
        regionLabel: regionLabel.trim(),
        lat: coords?.lat ?? null,
        lon: coords?.lon ?? null,
      },
      { onSuccess: () => navigate('/') },
    )
  }

  return (
    <main className="screen screen--parent">
      <h1 className="screen__title">{mode === 'onboarding' ? '처음 설정' : '설정'}</h1>
      <p className="screen__lead">
        {mode === 'onboarding'
          ? '아이 이름과 날씨를 확인할 곳만 정하면 준비가 끝납니다.'
          : '아이 이름과 날씨를 확인할 곳을 바꿀 수 있습니다.'}
      </p>

      <form className="form" onSubmit={handleSubmit}>
        <label className="field">
          <span className="field__label">아이를 부르는 이름</span>
          <input
            className="field__input"
            required
            maxLength={20}
            placeholder="예: 지우"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
          />
          <span className="field__hint">화면에 표시될 이름입니다. 실명이 아니어도 됩니다.</span>
        </label>

        <label className="field">
          <span className="field__label">날씨를 확인할 곳</span>
          <input
            className="field__input"
            maxLength={60}
            placeholder="예: 집"
            value={regionLabel}
            onChange={(e) => setRegionLabel(e.target.value)}
          />
        </label>

        <div className="field">
          <span className="field__label">위치</span>
          {coords ? (
            <p className="alert alert--info">
              위치를 저장했습니다. ({coords.lat.toFixed(2)}, {coords.lon.toFixed(2)} 근처)
            </p>
          ) : (
            <p className="field__hint">
              아이가 지내는 곳에서 눌러주세요. 위치는 날씨 조회에만 쓰이고, 보호자 계정으로만 접근할 수 있게 안전하게 보관됩니다.
            </p>
          )}
          <Button type="button" variant="secondary" onClick={requestLocation} disabled={locating}>
            {locating ? '위치 확인 중…' : coords ? '위치 다시 가져오기' : '현재 위치 사용'}
          </Button>
          {locationError && <p className="alert alert--error">{locationError}</p>}
        </div>

        {saveSettings.isError && <p className="alert alert--error">저장하지 못했습니다. 다시 시도해주세요.</p>}

        <Button type="submit" disabled={saveSettings.isPending || nickname.trim().length === 0}>
          {saveSettings.isPending ? '저장 중…' : mode === 'onboarding' ? '시작하기' : '저장'}
        </Button>
        {mode === 'onboarding' && (
          <p className="field__hint">위치는 나중에 추가해도 됩니다. 없으면 계절 기준으로 추천합니다.</p>
        )}
      </form>

      {mode === 'edit' && (
        <Button type="button" variant="secondary" onClick={() => supabase.auth.signOut()}>
          로그아웃
        </Button>
      )}
    </main>
  )
}
