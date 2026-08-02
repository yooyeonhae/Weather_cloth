import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { supabase } from '@/data/supabaseClient'
import { ChildrenSection } from './ChildrenSection'
import { DashboardSection } from './DashboardSection'
import { DressCodeSection } from './DressCodeSection'
import { useSaveRegionSettings, useSettings } from './queries'
import { ShoppingLinksSection } from './ShoppingLinksSection'

/**
 * 설정 화면. 온보딩(첫 진입, 아이+지역만 최소로)과 이후 편집(아이 관리 전체 + 쇼핑몰 +
 * 지정복 + 대시보드)에서 같은 화면을 쓰되, 편집 모드에서만 확장 섹션을 보여준다.
 */
export function SettingsScreen({ mode }: { mode: 'onboarding' | 'edit' }) {
  const navigate = useNavigate()
  const { data: settings } = useSettings()
  const saveRegion = useSaveRegionSettings()

  const children = settings?.children ?? []
  const activeChildId = settings?.activeChildId ?? children[0]?.id ?? null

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

  function handleRegionSubmit(event: React.FormEvent) {
    event.preventDefault()
    saveRegion.mutate(
      { regionLabel: regionLabel.trim(), lat: coords?.lat ?? null, lon: coords?.lon ?? null },
      {
        onSuccess: () => {
          if (mode === 'onboarding' && children.length > 0) navigate('/')
        },
      },
    )
  }

  return (
    <main className="screen screen--parent">
      <h1 className="screen__title">{mode === 'onboarding' ? '처음 설정' : '설정'}</h1>
      <p className="screen__lead">
        {mode === 'onboarding'
          ? '아이 이름과 날씨를 확인할 곳만 정하면 준비가 끝납니다.'
          : '아이·지역·쇼핑몰·지정복을 관리할 수 있습니다.'}
      </p>

      <ChildrenSection children={children} activeChildId={activeChildId} />

      <form className="form" onSubmit={handleRegionSubmit}>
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

        {saveRegion.isError && <p className="alert alert--error">저장하지 못했습니다. 다시 시도해주세요.</p>}

        <Button type="submit" disabled={saveRegion.isPending}>
          {saveRegion.isPending ? '저장 중…' : mode === 'onboarding' ? '시작하기' : '지역 저장'}
        </Button>
        {mode === 'onboarding' && (
          <p className="field__hint">
            {children.length === 0
              ? '먼저 위에서 아이를 추가해주세요. 위치는 나중에 추가해도 됩니다.'
              : '위치는 나중에 추가해도 됩니다. 없으면 계절 기준으로 추천합니다.'}
          </p>
        )}
      </form>

      {mode === 'edit' && (
        <>
          <ShoppingLinksSection />
          {activeChildId && <DressCodeSection childId={activeChildId} />}
          {activeChildId && <DashboardSection childId={activeChildId} />}
          <Button type="button" variant="secondary" onClick={() => supabase.auth.signOut()}>
            로그아웃
          </Button>
        </>
      )}
    </main>
  )
}
