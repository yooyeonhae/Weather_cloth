import { useQuery } from '@tanstack/react-query'
import * as repository from '@/data/repository'
import type { Season } from '@/types/clothing'

export type WeatherSource = 'live' | 'cache' | 'stale_cache' | 'seasonal_default'

/**
 * 화면에서 쓰는 날씨 값은 항상 값이 채워져 있다(null 없음). API가 완전히 실패하거나
 * 위치를 아직 설정하지 않은 경우에도 계절 기본값으로 대체해 추천 로직이 항상 돌아가게 한다
 * (CLAUDE.md: API 실패 시 전날 캐시 → 계절 기본값 폴백).
 */
export interface TodayWeather {
  temperatureC: number
  humidityPercent: number | null
  precipitationProbability: number
  precipitationType: 'none' | 'rain' | 'rain_snow' | 'snow' | 'shower'
  sky: 'clear' | 'partly_cloudy' | 'cloudy'
  source: WeatherSource
}

const SKY_LABEL: Record<TodayWeather['sky'], string> = {
  clear: '맑음',
  partly_cloudy: '구름 조금',
  cloudy: '흐림',
}

const PRECIPITATION_LABEL: Partial<Record<TodayWeather['precipitationType'], string>> = {
  rain: '비',
  rain_snow: '진눈깨비',
  snow: '눈',
  shower: '소나기',
}

/** 홈 화면 상단에 보여줄 한 줄 날씨 상태. 강수 중이면 하늘 상태보다 강수를 우선한다. */
export function weatherConditionLabel(weather: TodayWeather): string {
  return PRECIPITATION_LABEL[weather.precipitationType] ?? SKY_LABEL[weather.sky]
}

export function currentSeason(date = new Date()): Season {
  const month = date.getMonth() + 1
  if (month >= 3 && month <= 5) return 'spring'
  if (month >= 6 && month <= 8) return 'summer'
  if (month >= 9 && month <= 11) return 'fall'
  return 'winter'
}

/** 날씨를 전혀 못 가져왔을 때 쓰는 계절별 대략값. 정확한 예보가 아니라 "뭐라도 보여주기" 위한 최후 폴백. */
const SEASON_DEFAULT_WEATHER: Record<Season, Omit<TodayWeather, 'source'>> = {
  spring: { temperatureC: 15, humidityPercent: null, precipitationProbability: 20, precipitationType: 'none', sky: 'partly_cloudy' },
  summer: { temperatureC: 27, humidityPercent: null, precipitationProbability: 30, precipitationType: 'none', sky: 'partly_cloudy' },
  fall: { temperatureC: 16, humidityPercent: null, precipitationProbability: 20, precipitationType: 'none', sky: 'partly_cloudy' },
  winter: { temperatureC: 1, humidityPercent: null, precipitationProbability: 20, precipitationType: 'none', sky: 'clear' },
}

function seasonalFallback(season: Season): TodayWeather {
  return { ...SEASON_DEFAULT_WEATHER[season], source: 'seasonal_default' }
}

export function useTodayWeather(lat: number | null, lon: number | null) {
  const season = currentSeason()

  return useQuery({
    queryKey: ['weather', lat, lon, season],
    queryFn: async (): Promise<TodayWeather> => {
      if (lat == null || lon == null) return seasonalFallback(season)

      const result = await repository.getTodayWeather(lat, lon)
      if (result.source === 'unavailable' || result.temperatureC == null) {
        return seasonalFallback(season)
      }

      return {
        temperatureC: result.temperatureC,
        humidityPercent: result.humidityPercent ?? null,
        precipitationProbability: result.precipitationProbability ?? 0,
        precipitationType: result.precipitationType ?? 'none',
        sky: result.sky ?? 'partly_cloudy',
        source: result.source,
      }
    },
    staleTime: 10 * 60 * 1000, // 등원 준비하는 동안 같은 값을 재사용. 10분 안에는 다시 안 부른다.
  })
}
