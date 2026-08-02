// Deno Edge Function — 에어코리아 대기오염정보(공공데이터포털) 미세먼지 프록시
//
// 프론트엔드는 이 함수만 호출한다. 서비스키는 이 함수 밖으로 나가지 않는다
// (CLAUDE.md 미세먼지 API 연동 규칙). 배포 전 시크릿을 등록한다:
//
//   supabase secrets set AIRKOREA_SERVICE_KEY="<공공데이터포털에서 발급받은 서비스키>"
//
// 흐름: 오늘자 캐시 확인 → 없으면 (1)위경도→TM좌표 변환 (2)근접 측정소 조회
// (getNearbyMsrstnList) (3)해당 측정소 실시간 측정정보 조회(getMsrstnAcctoRltmMesureDnsty)
// → air_quality_cache에 저장 → 응답.
//
// ⚠️ 검증 필요: 아래 TM좌표 변환은 공공 API 연동 예제에서 흔히 쓰이는 람베르트 정형 원추
// 도법(LCC) 계수를 사용했다. 에어코리아 getNearbyMsrstnList의 tmX/tmY가 정확히 이 좌표계와
// 일치하는지는 실제 서비스키 발급 후 공공데이터포털 문서로 재확인해야 한다. 좌표/응답 파싱
// 중 하나라도 예상과 다르면 예외를 던져 unavailable로 폴백한다 — "틀린 값을 그럴듯하게
// 보여주는 것"보다 "조용히 숨기는 것"이 미세먼지처럼 근거 없이 계절값으로 대체할 수 없는
// 데이터에는 더 안전하다(CLAUDE.md 미세먼지 API 연동 규칙).
//
// 날씨와 마찬가지로 인증은 Supabase Edge Functions의 기본 JWT 검증에 맡긴다(verify_jwt 기본값 true).

import { createClient } from 'npm:@supabase/supabase-js@2'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const AIRKOREA_SERVICE_KEY = Deno.env.get('AIRKOREA_SERVICE_KEY')!

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

type Grade = 'good' | 'moderate' | 'bad' | 'very_bad'

interface AirQualityPayload {
  grade: Grade
  pm10: number | null
  pm25: number | null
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

    // weather_cache와 동일하게 소수점 2자리(약 1km) 격자로 반올림(CLAUDE.md 개인정보 처리).
    const latGrid = Math.round(lat * 100) / 100
    const lonGrid = Math.round(lon * 100) / 100
    const today = kstDateString(new Date())

    const { data: cached } = await supabase
      .from('air_quality_cache')
      .select('payload')
      .eq('lat_grid', latGrid)
      .eq('lon_grid', lonGrid)
      .eq('observed_date', today)
      .maybeSingle()

    if (cached) {
      return jsonResponse(cached.payload)
    }

    const payload = await fetchFromAirKorea(lat, lon)

    await supabase.from('air_quality_cache').upsert({
      lat_grid: latGrid,
      lon_grid: lonGrid,
      observed_date: today,
      payload,
    })

    return jsonResponse(payload)
  } catch (error) {
    // 날씨와 달리 계절 기본값으로 대체할 근거가 없다 — 실패하면 조용히 숨긴다(호출부가 null 취급).
    console.error('air-quality-proxy 오류:', error)
    return jsonResponse({ error: '미세먼지 정보를 가져오지 못했습니다.' }, 502)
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

// ---------- 위경도 → TM좌표 (람베르트 정형 원추도법, 검증 필요 — 파일 상단 주석 참고) ----------

function toTmCoords(lat: number, lon: number): { tmX: number; tmY: number } {
  const DEGRAD = Math.PI / 180.0
  const RE = 6371.00877
  const GRID = 5.0
  const SLAT1 = 30.0 * DEGRAD
  const SLAT2 = 60.0 * DEGRAD
  const OLON = 126.0 * DEGRAD
  const OLAT = 38.0 * DEGRAD
  const XO = 43
  const YO = 136

  const re = RE / GRID
  let sn = Math.tan(Math.PI * 0.25 + SLAT2 * 0.5) / Math.tan(Math.PI * 0.25 + SLAT1 * 0.5)
  sn = Math.log(Math.cos(SLAT1) / Math.cos(SLAT2)) / Math.log(sn)
  let sf = Math.tan(Math.PI * 0.25 + SLAT1 * 0.5)
  sf = (Math.pow(sf, sn) * Math.cos(SLAT1)) / sn
  let ro = Math.tan(Math.PI * 0.25 + OLAT * 0.5)
  ro = (re * sf) / Math.pow(ro, sn)

  const rlat = lat * DEGRAD
  let ra = Math.tan(Math.PI * 0.25 + rlat * 0.5)
  ra = (re * sf) / Math.pow(ra, sn)

  let theta = lon * DEGRAD - OLON
  if (theta > Math.PI) theta -= 2.0 * Math.PI
  if (theta < -Math.PI) theta += 2.0 * Math.PI
  theta *= sn

  return {
    tmX: ra * Math.sin(theta) + XO,
    tmY: ro - ra * Math.cos(theta) + YO,
  }
}

// ---------- 에어코리아 대기오염정보 조회 서비스 ----------

interface NearbyStation {
  stationName: string
}

interface RealtimeMeasure {
  pm10Value?: string
  pm10Grade?: string
  pm25Value?: string
  pm25Grade?: string
}

const AIRKOREA_BASE = 'https://apis.data.go.kr/B552584'

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url)
  if (!response.ok) {
    const bodyText = await response.text().catch(() => '')
    throw new Error(`에어코리아 응답 오류: ${response.status} ${bodyText.slice(0, 300)}`)
  }
  return response.json()
}

async function findNearestStation(lat: number, lon: number): Promise<string> {
  const { tmX, tmY } = toTmCoords(lat, lon)
  const params = new URLSearchParams({
    serviceKey: AIRKOREA_SERVICE_KEY,
    returnType: 'json',
    tmX: String(tmX),
    tmY: String(tmY),
  })
  const body = (await fetchJson(`${AIRKOREA_BASE}/MsrstnInfoInqireSvc/getNearbyMsrstnList?${params.toString()}`)) as {
    response?: { body?: { items?: NearbyStation[] } }
  }
  const stationName = body.response?.body?.items?.[0]?.stationName
  if (!stationName) throw new Error('근접 측정소를 찾지 못했습니다.')
  return stationName
}

function gradeFromCode(code: string | undefined): number {
  const parsed = code != null ? Number(code) : NaN
  return Number.isFinite(parsed) ? parsed : 0
}

async function fetchFromAirKorea(lat: number, lon: number): Promise<AirQualityPayload> {
  const stationName = await findNearestStation(lat, lon)

  const params = new URLSearchParams({
    serviceKey: AIRKOREA_SERVICE_KEY,
    returnType: 'json',
    stationName,
    dataTerm: 'DAILY',
    ver: '1.3',
  })
  const body = (await fetchJson(`${AIRKOREA_BASE}/ArpltnInforInqireSvc/getMsrstnAcctoRltmMesureDnsty?${params.toString()}`)) as {
    response?: { body?: { items?: RealtimeMeasure[] } }
  }
  const latest = body.response?.body?.items?.[0]
  if (!latest) throw new Error('실시간 측정정보가 없습니다.')

  // pm10Grade/pm25Grade: 1=좋음, 2=보통, 3=나쁨, 4=매우나쁨. 둘 중 더 나쁜 등급을 최종값으로 쓴다.
  const worstGradeCode = Math.max(gradeFromCode(latest.pm10Grade), gradeFromCode(latest.pm25Grade))
  const GRADE_BY_CODE: Record<number, Grade> = { 1: 'good', 2: 'moderate', 3: 'bad', 4: 'very_bad' }
  const grade = GRADE_BY_CODE[worstGradeCode]
  if (!grade) throw new Error(`알 수 없는 등급 코드: ${worstGradeCode}`)

  return {
    grade,
    pm10: latest.pm10Value != null ? Number(latest.pm10Value) : null,
    pm25: latest.pm25Value != null ? Number(latest.pm25Value) : null,
  }
}
