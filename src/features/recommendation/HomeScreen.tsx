import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { AirQualityResult } from '@/data/repository'
import { CATEGORY_EMOJI } from '@/features/closet/options'
import { useClothes } from '@/features/closet/queries'
import type { ClothingWithUrl } from '@/features/closet/queries'
import { useDressCodeSchedule, useShoppingLinks } from '@/features/settings/queries'
import type { ClothingCategory } from '@/types/clothing'
import { CATEGORY_LABEL, THICKNESS_LABEL } from '@/types/clothing'
import {
  useAirQuality,
  useDailyComment,
  useRecentOutfitHistory,
  useRecordOutfitHistory,
  useRemoveTodayPick,
  useSaveDailyComment,
  useTodayPicks,
} from './queries'
import { recommendOutfit } from './recommend'
import { currentSeason, useTodayWeather, weatherConditionLabel } from './weather'
import type { TodayWeather } from './weather'

const TODAY_LABEL_FORMAT = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' })

const AIR_QUALITY_LABEL: Record<AirQualityResult['grade'], string> = {
  good: '좋음',
  moderate: '보통',
  bad: '나쁨',
  very_bad: '매우 나쁨',
}

/** 홈(오늘의 추천). 날씨 + 옷장을 조합해 오늘 입을 조합을 보여준다. */
export function HomeScreen({
  childId,
  childNickname,
  lat,
  lon,
}: {
  childId: string
  childNickname: string
  lat: number | null
  lon: number | null
}) {
  const today = useMemo(() => new Date(), [])
  const todayWeekday = today.getDay()
  const tomorrowWeekday = (todayWeekday + 1) % 7

  const { data: clothes, isPending: clothesPending, isError: clothesError } = useClothes(childId)
  const { data: weather, isPending: weatherPending } = useTodayWeather(lat, lon)
  const { data: airQuality } = useAirQuality(lat, lon)
  const { data: dressSchedule } = useDressCodeSchedule(childId)
  const { data: recentHistory } = useRecentOutfitHistory(childId, today)
  const { data: todayPicks } = useTodayPicks(childId, today)
  const { data: shoppingLinks } = useShoppingLinks()
  const { data: comment } = useDailyComment(childId, today)

  const recordHistory = useRecordOutfitHistory()
  const removeTodayPick = useRemoveTodayPick(childId, today)

  const [editingComment, setEditingComment] = useState(false)
  const [commentDraft, setCommentDraft] = useState('')
  const saveComment = useSaveDailyComment(childId, today)

  const items = clothes ?? []
  const ready = items.some((item) => item.category === 'top') && items.some((item) => item.category === 'bottom')
  const season = currentSeason()

  const dressCodeTodayEntry = dressSchedule?.find((entry) => entry.weekday === todayWeekday)
  const dressCodeTomorrowEntry = dressSchedule?.find((entry) => entry.weekday === tomorrowWeekday)
  const dressCodeItem = dressCodeTodayEntry
    ? items.find((item) => item.id === dressCodeTodayEntry.clothingId && item.status === 'available')
    : undefined

  const recentIds = useMemo(() => new Set(recentHistory ?? []), [recentHistory])

  // 옷장/날씨 내용이 그대로인데 리렌더될 때마다(예: 화면 전환 후 복귀, react-query 백그라운드
  // refetch) 추천이 다시 계산되는 것을 막는다. 옷 목록은 id+status로, 날씨는 실제 값으로
  // 시그니처를 만들어 "내용"이 같으면 재계산하지 않는다.
  const clothesSignature = items.map((item) => `${item.id}:${item.status}`).join(',')
  const outfit = useMemo(() => {
    if (!weather) return null
    return recommendOutfit(weather, season, items, recentIds)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clothesSignature, season, weather?.temperatureC, weather?.precipitationType, weather?.precipitationProbability, recentIds])

  // 지정복이 없는 날에 한해, 오늘 확정된 후보를 이력에 남긴다(PRD 6.2 9번 반복 회피용).
  const recordedSignatureRef = useRef<string | null>(null)
  useEffect(() => {
    if (dressCodeItem || !outfit) return
    const ids = [...outfit.tops, ...outfit.bottoms, ...outfit.dresses, outfit.outer, outfit.shoes]
      .filter((item): item is ClothingWithUrl => item != null)
      .map((item) => item.id)
    if (ids.length === 0) return
    const signature = [...ids].sort().join(',')
    if (recordedSignatureRef.current === signature) return
    recordedSignatureRef.current = signature
    recordHistory.mutate({ childId, date: today, clothingIds: ids })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dressCodeItem, outfit])

  function speak(text: string) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'ko-KR'
    window.speechSynthesis.speak(utterance)
  }

  function handleSaveComment(event: React.FormEvent) {
    event.preventDefault()
    const trimmed = commentDraft.trim()
    if (!trimmed) return
    saveComment.mutate(trimmed, { onSuccess: () => setEditingComment(false) })
  }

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

  const candidateGroups = [
    { key: 'tops', label: '상의', items: outfit.tops },
    { key: 'bottoms', label: '하의', items: outfit.bottoms },
    { key: 'dresses', label: '원피스/세트', items: outfit.dresses },
    { key: 'outer', label: '아우터', items: outfit.outer ? [outfit.outer] : [] },
    { key: 'shoes', label: '신발', items: outfit.shoes ? [outfit.shoes] : [] },
  ].filter((group) => group.items.length > 0)

  const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window
  const speakText = [outfit.message, comment].filter(Boolean).join(' ')

  return (
    <main className="screen">
      <p className="home__date">{TODAY_LABEL_FORMAT.format(today)}</p>
      <h1 className="screen__title">{childNickname}, 좋은 아침!</h1>

      <div className="home__today-card">
        <div className="home__weather-row">
          <WeatherIcon weather={weather} />
          <div>
            <p className="home__weather-card__temp">{weather.temperatureC}°</p>
            <p className="home__weather-card__desc">
              {weatherConditionLabel(weather)}
              {weather.humidityPercent != null && <> · 습도 {weather.humidityPercent}%</>}
            </p>
          </div>
        </div>

        {airQuality && <p className="home__air-quality">미세먼지 {AIR_QUALITY_LABEL[airQuality.grade]}</p>}

        <div className="home__message-row">
          <p className="home__message">
            {outfit.message.split(outfit.tempPhrase).map((chunk, i, chunks) => (
              <Fragment key={i}>
                {chunk}
                {i < chunks.length - 1 && <em className="home__message-highlight">{outfit.tempPhrase}</em>}
              </Fragment>
            ))}
          </p>
          {canSpeak && (
            <button type="button" className="tts-button" aria-label="읽어주기" onClick={() => speak(speakText)}>
              🔊
            </button>
          )}
        </div>
      </div>

      {comment && !editingComment && (
        <p className="home__comment">
          “{comment}”{' '}
          <button
            type="button"
            className="home__comment-edit"
            onClick={() => {
              setCommentDraft(comment)
              setEditingComment(true)
            }}
          >
            수정
          </button>
        </p>
      )}
      {!comment && !editingComment && (
        <button
          type="button"
          className="home__comment-add"
          onClick={() => {
            setCommentDraft('')
            setEditingComment(true)
          }}
        >
          + 오늘의 한마디 남기기
        </button>
      )}
      {editingComment && (
        <form className="home__comment-form" onSubmit={handleSaveComment}>
          <textarea
            className="field__input"
            maxLength={200}
            rows={2}
            autoFocus
            value={commentDraft}
            onChange={(event) => setCommentDraft(event.target.value)}
            placeholder="아이에게 남길 한마디를 적어주세요."
          />
          <div className="home__comment-form__actions">
            <button type="submit" className="btn btn--primary btn--parent" disabled={saveComment.isPending || !commentDraft.trim()}>
              저장
            </button>
            <button type="button" className="btn btn--secondary btn--parent" onClick={() => setEditingComment(false)}>
              취소
            </button>
          </div>
        </form>
      )}

      {dressCodeItem ? (
        <>
          <p className="home__section-label">오늘은 지정복이 있어요</p>
          <ul className="outfit-grid">
            <OutfitCard category={dressCodeItem.category} item={dressCodeItem} />
          </ul>
        </>
      ) : (
        <>
          <p className="home__section-label">오늘 입을 옷</p>
          {candidateGroups.map((group) => (
            <div key={group.key} className="outfit-group">
              <p className="outfit-group__label">{group.label}</p>
              <ul className="outfit-grid">
                {group.items.map((item) => (
                  <OutfitCard key={item.id} category={item.category} item={item} />
                ))}
              </ul>
            </div>
          ))}

          {todayPicks && todayPicks.length > 0 && (
            <>
              <p className="home__section-label">보호자가 추가한 옷</p>
              <ul className="outfit-grid">
                {todayPicks.map((pick) => {
                  const item = items.find((i) => i.id === pick.clothingId)
                  if (!item) return null
                  return (
                    <li key={pick.id} className="outfit-card">
                      <OutfitCardPhoto category={item.category} item={item} />
                      <span className="outfit-card__label">{CATEGORY_LABEL[item.category]}</span>
                      <button type="button" className="outfit-card__remove" onClick={() => removeTodayPick.mutate(pick.id)}>
                        빼기
                      </button>
                    </li>
                  )
                })}
              </ul>
            </>
          )}

          <Link className="btn btn--secondary btn--link" to="/closet?pickForToday=1">
            옷장에서 옷 추가하기
          </Link>

          {outfit.missingOuterHint && (
            <p className="alert alert--info">겉옷을 등록하면 추운 날 추천에 같이 챙겨줄게요.</p>
          )}

          {outfit.missingOuterHint && shoppingLinks && shoppingLinks.length > 0 && (
            <div className="shopping-links">
              <p className="home__section-label">필요한 옷 사러가기</p>
              <ul className="shopping-links__list">
                {shoppingLinks.map((link) => (
                  <li key={link.id}>
                    <a className="btn btn--secondary btn--link" href={link.url} target="_blank" rel="noopener noreferrer">
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      {dressCodeTomorrowEntry && <p className="home__tomorrow-hint">내일은 지정복 있는 날이에요.</p>}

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

function OutfitCardPhoto({ category, item }: { category: ClothingCategory; item: ClothingWithUrl }) {
  return item.imageUrl ? (
    <img className="outfit-card__photo" src={item.imageUrl} alt={CATEGORY_LABEL[category]} />
  ) : (
    <div className="outfit-card__photo outfit-card__photo--missing" aria-hidden="true">
      {CATEGORY_EMOJI[category]}
    </div>
  )
}

function OutfitCard({ category, item }: { category: ClothingCategory; item: ClothingWithUrl }) {
  return (
    <li className="outfit-card">
      <OutfitCardPhoto category={category} item={item} />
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
