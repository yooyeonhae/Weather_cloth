import type { Clothing, ClothingCategory, ClothingThickness, Season } from '@/types/clothing'
import type { TodayWeather } from './weather'

export interface OutfitRecommendation<T extends Clothing> {
  top: T | null
  bottom: T | null
  outer: T | null
  shoes: T | null
  /** 아이에게 보여줄 한 줄 안내(예: "오늘은 좀 추워요, 겉옷 챙기자"). */
  message: string
  /** message 안에서 강조해서 보여줄 부분(예: "좀 추워요"). 홈 화면에서 색을 다르게 입힌다. */
  tempPhrase: string
  /** 겉옷이 필요한 날씨인데 등록된 아우터가 없을 때만 true. */
  missingOuterHint: boolean
}

const THICKNESS_RANK: Record<ClothingThickness, number> = { thin: 0, normal: 1, thick: 2 }

function desiredThickness(tempC: number): ClothingThickness {
  if (tempC >= 23) return 'thin'
  if (tempC >= 9) return 'normal'
  return 'thick'
}

function needsOuter(tempC: number, rainy: boolean): boolean {
  return tempC < 17 || rainy
}

function isRainy(weather: TodayWeather): boolean {
  return weather.precipitationType !== 'none' || weather.precipitationProbability >= 60
}

/**
 * 후보 중 하나를 고른다: 계절 태그가 맞는 것 우선(없으면 전체로 완화) →
 * 비 오면 방수 우선(없으면 완화) → 두께가 가장 가까운 것들 중 무작위 하나.
 * 매번 완화하는 이유: 아침 준비 시간 안에는 "정확히 맞는 옷이 없어서 추천 없음"보다
 * 조금 안 맞아도 뭐라도 보여주는 쪽이 낫다(CLAUDE.md 3초 이내 노출 원칙).
 */
function pickItem<T extends Clothing>(
  items: T[],
  category: ClothingCategory,
  season: Season,
  desired: ClothingThickness,
  preferWaterproof: boolean,
): T | null {
  const pool = items.filter((item) => item.status === 'available' && item.category === category)
  if (pool.length === 0) return null

  const seasonal = pool.filter((item) => item.seasons.includes(season))
  const base = seasonal.length > 0 ? seasonal : pool

  const waterproofOnly = preferWaterproof ? base.filter((item) => item.waterproof) : []
  const candidates = waterproofOnly.length > 0 ? waterproofOnly : base

  const bestDistance = Math.min(
    ...candidates.map((item) => Math.abs(THICKNESS_RANK[item.thickness] - THICKNESS_RANK[desired])),
  )
  const tied = candidates.filter(
    (item) => Math.abs(THICKNESS_RANK[item.thickness] - THICKNESS_RANK[desired]) === bestDistance,
  )
  return tied[Math.floor(Math.random() * tied.length)] ?? null
}

function weatherMessage(tempC: number, rainy: boolean): { message: string; tempPhrase: string } {
  const tempPhrase =
    tempC >= 28
      ? '많이 더워요'
      : tempC >= 23
        ? '따뜻해요'
        : tempC >= 17
          ? '선선해요'
          : tempC >= 9
            ? '좀 쌀쌀해요'
            : '많이 추워요'

  const actionPhrase =
    tempC >= 23 ? '얇게 입어요' : tempC >= 17 ? '가볍게 입어요' : tempC >= 9 ? '겉옷 챙기자' : '겉옷 꼭 입자'

  const rainPhrase = rainy ? ' 비가 올 수 있어요, 방수 신발이 좋아요.' : ''
  return { message: `오늘은 ${tempPhrase}, ${actionPhrase}.${rainPhrase}`, tempPhrase }
}

export function recommendOutfit<T extends Clothing>(
  weather: TodayWeather,
  season: Season,
  clothes: T[],
): OutfitRecommendation<T> {
  const desired = desiredThickness(weather.temperatureC)
  const rainy = isRainy(weather)
  const outerNeeded = needsOuter(weather.temperatureC, rainy)

  const top = pickItem(clothes, 'top', season, desired, false)
  const bottom = pickItem(clothes, 'bottom', season, desired, false)
  const shoes = pickItem(clothes, 'shoes', season, desired, rainy)
  const outer = outerNeeded ? pickItem(clothes, 'outer', season, desired, rainy) : null
  const { message, tempPhrase } = weatherMessage(weather.temperatureC, rainy)

  return {
    top,
    bottom,
    outer,
    shoes,
    message,
    tempPhrase,
    missingOuterHint: outerNeeded && outer === null,
  }
}
