import { Fragment, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { CATEGORY_EMOJI } from '@/features/closet/options'
import { useClothes } from '@/features/closet/queries'
import type { ClothingWithUrl } from '@/features/closet/queries'
import type { ClothingCategory } from '@/types/clothing'
import { CATEGORY_LABEL, THICKNESS_LABEL } from '@/types/clothing'
import { recommendOutfit } from './recommend'
import { currentSeason, useTodayWeather, weatherConditionLabel } from './weather'
import type { TodayWeather } from './weather'

const OUTFIT_CATEGORIES = ['top', 'bottom', 'outer', 'shoes'] as const

const TODAY_LABEL_FORMAT = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' })

/** 홈(오늘의 추천). 날씨 + 옷장을 조합해 오늘 입을 조합을 보여준다. */
export function HomeScreen({
  childNickname,
  lat,
  lon,
}: {
  childNickname: string
  lat: number | null
  lon: number | null
}) {
  const { data: clothes, isPending: clothesPending, isError: clothesError } = useClothes()
  const { data: weather, isPending: weatherPending } = useTodayWeather(lat, lon)

  const items = clothes ?? []
  const ready = items.some((item) => item.category === 'top') && items.some((item) => item.category === 'bottom')
  const season = currentSeason()

  // 옷장/날씨 내용이 그대로인데 리렌더될 때마다(예: 화면 전환 후 복귀, react-query 백그라운드
  // refetch) pickItem의 무작위 동률 선택이 다시 돌아 추천 옷이 제멋대로 바뀌는 것을 막는다.
  // 옷 목록은 id+status로, 날씨는 실제 값으로 시그니처를 만들어 "내용"이 같으면 재계산하지 않는다.
  const clothesSignature = items.map((item) => `${item.id}:${item.status}`).join(',')
  const outfit = useMemo(() => {
    if (!weather) return null
    return recommendOutfit(weather, season, items)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clothesSignature, season, weather?.temperatureC, weather?.precipitationType, weather?.precipitationProbability])

  if (clothesError) {
    return (
      <main className="screen">
        <h1 className="screen__title">{childNickname}, 좋은 아침!</h1>
        <p className="alert alert--error">옷장을 불러오지 못했어요. 화면을 새로 열어주세요.</p>
      </main>
    )
  }

  if (!clothesPending && !ready) {
    return (
      <main className="screen">
        <h1 className="screen__title">{childNickname}, 좋은 아침!</h1>
        <p className="screen__lead">상의와 하의를 먼저 등록하면 추천을 만들 수 있어요.</p>
        <Link className="btn btn--primary btn--kid btn--link" to="/closet">
          옷장 보기
        </Link>
      </main>
    )
  }

  if (clothesPending || weatherPending || !weather || !outfit) {
    return <HomeSkeleton childNickname={childNickname} />
  }

  return (
    <main className="screen">
      <p className="home__date">{TODAY_LABEL_FORMAT.format(new Date())}</p>
      <h1 className="screen__title">{childNickname}, 좋은 아침!</h1>

      <div className="home__weather-card">
        <WeatherIcon weather={weather} />
        <div>
          <p className="home__weather-card__temp">{weather.temperatureC}°</p>
          <p className="home__weather-card__desc">
            {weatherConditionLabel(weather)}
            {weather.humidityPercent != null && <> · 습도 {weather.humidityPercent}%</>}
          </p>
        </div>
      </div>

      <p className="home__section-label">오늘의 한마디</p>
      <p className="home__message">
        {outfit.message.split(outfit.tempPhrase).map((chunk, i, chunks) => (
          <Fragment key={i}>
            {chunk}
            {i < chunks.length - 1 && <em className="home__message-highlight">{outfit.tempPhrase}</em>}
          </Fragment>
        ))}
      </p>

      <p className="home__section-label">오늘 입을 옷</p>
      <ul className="outfit-grid">
        {OUTFIT_CATEGORIES.map((category) => {
          const item = outfit[category]
          if (!item) return null
          return <OutfitCard key={category} category={category} item={item} />
        })}
      </ul>

      {outfit.missingOuterHint && (
        <p className="alert alert--info">겉옷을 등록하면 추운 날 추천에 같이 챙겨줄게요.</p>
      )}

      {weather.source === 'seasonal_default' && (
        <p className="home__weather-note">
          {lat == null
            ? '설정에서 위치를 등록하면 오늘 날씨에 맞게 추천해줄게요.'
            : '오늘 날씨를 가져오지 못해 계절 기준으로 추천했어요.'}
        </p>
      )}

      <Link className="btn btn--secondary btn--link" to="/closet">
        옷장 보기
      </Link>
    </main>
  )
}

/** 하늘/강수 상태를 손그림 느낌의 선 아이콘으로 보여준다 — 텍스트보다 이미지가 먼저 눈에 들어오도록. */
function WeatherIcon({ weather }: { weather: TodayWeather }) {
  const isPrecipitating = weather.precipitationType !== 'none'
  const isSnowy = weather.precipitationType === 'snow' || weather.precipitationType === 'rain_snow'

  return (
    <svg className="home__weather-card__icon" viewBox="0 0 40 40" fill="none" aria-hidden="true">
      {weather.sky !== 'cloudy' && !isPrecipitating && (
        <circle cx="15" cy="16" r="8" stroke="var(--color-primary)" strokeWidth="2" />
      )}
      {(weather.sky !== 'clear' || isPrecipitating) && (
        <path
          d="M27 21a6 6 0 0 0-2-11.6A8 8 0 0 0 10 12a6 6 0 0 0 1 12h16a5 5 0 0 0 0-3z"
          fill="var(--color-surface)"
          stroke="var(--color-text-muted)"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      )}
      {isPrecipitating &&
        (isSnowy ? (
          <>
            <circle cx="14" cy="31" r="1.6" fill="var(--color-cool)" />
            <circle cx="20" cy="34" r="1.6" fill="var(--color-cool)" />
            <circle cx="26" cy="31" r="1.6" fill="var(--color-cool)" />
          </>
        ) : (
          <>
            <path d="M14 29l-2 5" stroke="var(--color-rain)" strokeWidth="2" strokeLinecap="round" />
            <path d="M20 29l-2 5" stroke="var(--color-rain)" strokeWidth="2" strokeLinecap="round" />
            <path d="M26 29l-2 5" stroke="var(--color-rain)" strokeWidth="2" strokeLinecap="round" />
          </>
        ))}
    </svg>
  )
}

function OutfitCard({ category, item }: { category: ClothingCategory; item: ClothingWithUrl }) {
  return (
    <li className="outfit-card">
      {item.imageUrl ? (
        <img className="outfit-card__photo" src={item.imageUrl} alt={CATEGORY_LABEL[category]} />
      ) : (
        <div className="outfit-card__photo outfit-card__photo--missing" aria-hidden="true">
          {CATEGORY_EMOJI[category]}
        </div>
      )}
      <span className="outfit-card__label">{CATEGORY_LABEL[category]}</span>
      <span className="outfit-card__meta">{THICKNESS_LABEL[item.thickness]}</span>
    </li>
  )
}

function HomeSkeleton({ childNickname }: { childNickname: string }) {
  return (
    <main className="screen">
      <h1 className="screen__title">{childNickname}, 좋은 아침!</h1>
      <p className="screen__lead">오늘 날씨를 확인하고 있어요…</p>
      <ul className="outfit-grid" aria-hidden="true">
        {[0, 1, 2].map((n) => (
          <li key={n} className="outfit-card outfit-card--skeleton" />
        ))}
      </ul>
    </main>
  )
}
