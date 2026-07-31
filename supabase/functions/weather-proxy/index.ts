// Deno Edge Function — OpenWeatherMap(Current Weather Data) 날씨 프록시
//
// 프론트엔드는 이 함수만 호출한다. OpenWeatherMap API 키는 이 함수 밖으로 나가지 않는다
// (CLAUDE.md 날씨 API 연동 규칙). 배포 전 시크릿을 등록한다:
//
//   supabase secrets set OPENWEATHERMAP_API_KEY="<https://home.openweathermap.org/api_keys 에서 발급받은 키>"
//
// 흐름: 오늘자 캐시 확인 → 없으면 OpenWeatherMap 호출 → weather_cache에 저장 → 응답.
// 호출 실패 시: 가장 최근 캐시로 폴백 → 그것도 없으면 source: 'unavailable' 반환.
// 계절 기본값은 여기서 만들지 않는다 — 완전 오프라인(이 함수 호출 자체가 실패)일 때도
// 뭔가 보여줘야 하므로, 그 마지막 폴백은 호출부(프론트엔드)에서 적용한다.
//
// 인증: Supabase Edge Functions는 기본적으로 요청의 JWT를 검증한다(verify_jwt 기본값 true).
// 로그인하지 않은 요청은 함수 코드에 도달하기 전에 401로 거부되므로 별도 인증 로직이 없다.
//
// ⚠️ 무료 티어(Current Weather Data, /data/2.5/weather)는 강수확률(pop)을 제공하지 않는다.
// 응답에 rain/snow 필드가 있으면(지금 내리고 있으면) precipitationProbability를 100으로,
// 없으면 0으로 근사한다 — 예보 기반 확률이 아니라 "지금 내리고 있는지"의 대체값이다.

import { createClient } from 'npm:@supabase/supabase-js@2'

// SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY는 Supabase가 Edge Function 런타임에 자동 주입한다.
// OPENWEATHERMAP_API_KEY만 배포 전 별도로 등록한다: supabase secrets set OPENWEATHERMAP_API_KEY="..."
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const OPENWEATHERMAP_API_KEY = Deno.env.get('OPENWEATHERMAP_API_KEY')!

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

type Sky = 'clear' | 'partly_cloudy' | 'cloudy'
type PrecipitationType = 'none' | 'rain' | 'rain_snow' | 'snow' | 'shower'

interface WeatherPayload {
  temperatureC: number | null
  humidityPercent: number | null
  precipitationProbability: number | null
  sky: Sky | null
  precipitationType: PrecipitationType | null
  fcstDate: string
  fcstTime: string
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS })
  }

  try {
    const { lat, lon } = await req.json()
    if (typeof lat !== 'number' || typeof lon !== 'number') {
      return jsonResponse({ error: 'lat/lon이 필요합니다.' }, 400)
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

    // weather_cache는 소수점 2자리(약 1km) 격자로 반올림해 저장한다 — 특정 가정의 정확한
    // 위치가 이 테이블에 남지 않도록 하기 위함(CLAUDE.md 개인정보 처리).
    const latGrid = Math.round(lat * 100) / 100
    const lonGrid = Math.round(lon * 100) / 100
    const today = kstDateString(new Date())

    const { data: cached } = await supabase
      .from('weather_cache')
      .select('payload')
      .eq('lat_grid', latGrid)
      .eq('lon_grid', lonGrid)
      .eq('observed_date', today)
      .maybeSingle()

    if (cached) {
      return jsonResponse({ ...cached.payload, source: 'cache' })
    }

    try {
      const payload = await fetchFromOpenWeatherMap(lat, lon)
      await supabase.from('weather_cache').upsert({
        lat_grid: latGrid,
        lon_grid: lonGrid,
        observed_date: today,
        payload,
      })
      return jsonResponse({ ...payload, source: 'live' })
    } catch (fetchError) {
      console.error('OpenWeatherMap 호출 실패, 캐시 폴백 시도:', fetchError)

      const { data: fallback } = await supabase
        .from('weather_cache')
        .select('payload, observed_date')
        .eq('lat_grid', latGrid)
        .eq('lon_grid', lonGrid)
        .order('observed_date', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (fallback) {
        return jsonResponse({ ...fallback.payload, source: 'stale_cache', observedDate: fallback.observed_date })
      }

      return jsonResponse({ source: 'unavailable' })
    }
  } catch (error) {
    console.error('weather-proxy 오류:', error)
    return jsonResponse({ error: '날씨를 가져오지 못했습니다.' }, 500)
  }
})

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

function kstDateString(date: Date): string {
  const kst = new Date(date.getTime() + 9 * 60 * 60 * 1000)
  return (
    String(kst.getUTCFullYear()) +
    '-' +
    String(kst.getUTCMonth() + 1).padStart(2, '0') +
    '-' +
    String(kst.getUTCDate()).padStart(2, '0')
  )
}

function kstTimeString(date: Date): string {
  const kst = new Date(date.getTime() + 9 * 60 * 60 * 1000)
  return String(kst.getUTCHours()).padStart(2, '0') + String(kst.getUTCMinutes()).padStart(2, '0')
}

// ---------- OpenWeatherMap: Current Weather Data ----------

/** 구름량(%)으로 하늘 상태를 추정한다. weather[0].id만으로는 맑음/구름 경계가 애매해 clouds.all을 우선한다. */
function skyFromClouds(cloudsAll: number | undefined): Sky {
  if (cloudsAll == null) return 'partly_cloudy'
  if (cloudsAll <= 25) return 'clear'
  if (cloudsAll <= 75) return 'partly_cloudy'
  return 'cloudy'
}

/** OpenWeatherMap 날씨 조건 코드 → 강수 형태. https://openweathermap.org/weather-conditions 참고. */
function precipitationTypeFromWeatherId(id: number | undefined): PrecipitationType {
  if (id == null) return 'none'
  if (id >= 200 && id < 300) return 'shower' // 뇌우
  if (id >= 300 && id < 400) return 'rain' // 이슬비
  if (id === 511) return 'rain_snow' // 어는 비
  if (id >= 500 && id < 600) return 'rain' // 비
  if (id >= 600 && id < 700) return id === 615 || id === 616 ? 'rain_snow' : 'snow' // 눈(615/616은 비+눈 혼합)
  return 'none' // 700번대(안개 등)·800번대(맑음/구름)는 강수 아님
}

async function fetchFromOpenWeatherMap(lat: number, lon: number): Promise<WeatherPayload> {
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lon),
    appid: OPENWEATHERMAP_API_KEY,
    units: 'metric',
  })
  const url = `https://api.openweathermap.org/data/2.5/weather?${params.toString()}`

  const response = await fetch(url)
  if (!response.ok) {
    // 본문에 message(예: "Invalid API key")가 담겨 있어 상태 코드만으로는 알 수 없는
    // 원인(키 오류/구독 미포함 등)을 로그에서 바로 확인할 수 있다. API 키 자체는 담기지 않는다.
    const bodyText = await response.text().catch(() => '')
    throw new Error(`OpenWeatherMap 응답 오류: ${response.status} ${bodyText.slice(0, 300)}`)
  }

  const body = await response.json()
  const weatherId: number | undefined = body?.weather?.[0]?.id
  const cloudsAll: number | undefined = body?.clouds?.all
  const temp: number | undefined = body?.main?.temp
  const humidity: number | undefined = body?.main?.humidity
  const isPrecipitatingNow = Boolean(body?.rain || body?.snow)
  const now = new Date()

  return {
    temperatureC: typeof temp === 'number' ? Math.round(temp) : null,
    humidityPercent: typeof humidity === 'number' ? Math.round(humidity) : null,
    precipitationProbability: isPrecipitatingNow ? 100 : 0,
    sky: skyFromClouds(cloudsAll),
    precipitationType: precipitationTypeFromWeatherId(weatherId),
    fcstDate: kstDateString(now),
    fcstTime: kstTimeString(now),
  }
}
