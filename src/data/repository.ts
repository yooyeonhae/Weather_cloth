import type {
  AppSettings,
  Clothing,
  ClothingCategory,
  ClothingStatus,
  ClothingThickness,
  Season,
} from '@/types/clothing'
import { supabase } from './supabaseClient'

/**
 * 데이터 접근 창구. 화면과 훅은 이 파일만 알고, Supabase는 여기서만 호출한다.
 * 스키마는 supabase/migrations 참고. RLS가 모든 조회/변경을 로그인한 보호자 본인 행으로
 * 제한하므로, 아래 함수들은 대부분 별도 소유권 검사 없이 쿼리를 그대로 던진다.
 */

const PHOTOS_BUCKET = 'clothes-photos'
const SIGNED_URL_TTL_SECONDS = 60 * 60 // 1시간. 목록 화면에 머무는 동안 만료되지 않을 정도로 넉넉히.

async function requireUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getSession()
  if (error) throw error
  const userId = data.session?.user.id
  if (!userId) throw new Error('로그인이 필요합니다.')
  return userId
}

// ---------- settings (profiles + children) ----------

interface ProfileRow {
  default_lat: number | null
  default_lon: number | null
  default_region_label: string | null
}

interface ChildRow {
  id: string
  nickname: string
  updated_at: string
}

export async function loadSettings(): Promise<AppSettings | null> {
  const userId = await requireUserId()

  const [{ data: profile, error: profileError }, { data: child, error: childError }] = await Promise.all([
    supabase
      .from('profiles')
      .select('default_lat, default_lon, default_region_label')
      .eq('id', userId)
      .maybeSingle<ProfileRow>(),
    supabase.from('children').select('id, nickname, updated_at').eq('parent_id', userId).maybeSingle<ChildRow>(),
  ])

  if (profileError) throw profileError
  if (childError) throw childError
  if (!child) return null // 아직 온보딩 전(아이 이름을 등록하지 않음)

  return {
    childNickname: child.nickname,
    regionLabel: profile?.default_region_label ?? '',
    lat: profile?.default_lat ?? null,
    lon: profile?.default_lon ?? null,
    updatedAt: child.updated_at,
  }
}

export async function saveSettings(input: Omit<AppSettings, 'updatedAt'>): Promise<AppSettings> {
  const userId = await requireUserId()

  // profiles 행은 회원가입 시 트리거(handle_new_user)가 이미 만들어 두므로 upsert는
  // 사실상 갱신이다. 위치를 아직 안 정했으면 lat/lon은 null로 저장된다.
  const { error: profileError } = await supabase.from('profiles').upsert({
    id: userId,
    default_lat: input.lat,
    default_lon: input.lon,
    default_region_label: input.regionLabel || null,
  })
  if (profileError) throw profileError

  const { data: existingChild, error: findError } = await supabase
    .from('children')
    .select('id')
    .eq('parent_id', userId)
    .maybeSingle<{ id: string }>()
  if (findError) throw findError

  const { error: childError } = existingChild
    ? await supabase.from('children').update({ nickname: input.childNickname }).eq('id', existingChild.id)
    : await supabase.from('children').insert({ parent_id: userId, nickname: input.childNickname })
  if (childError) throw childError

  return { ...input, updatedAt: new Date().toISOString() }
}

// ---------- clothes ----------

interface ClothingRow {
  id: string
  category: ClothingCategory
  thickness: ClothingThickness
  seasons: Season[]
  waterproof: boolean
  status: ClothingStatus
  image_path: string
  created_at: string
}

const CLOTHING_COLUMNS = 'id, category, thickness, seasons, waterproof, status, image_path, created_at'

function mapRow(row: ClothingRow): Clothing {
  return {
    id: row.id,
    category: row.category,
    thickness: row.thickness,
    seasons: row.seasons,
    waterproof: row.waterproof,
    status: row.status,
    imagePath: row.image_path,
    createdAt: row.created_at,
  }
}

export async function listClothes(): Promise<Clothing[]> {
  await requireUserId()
  const { data, error } = await supabase
    .from('clothes')
    .select(CLOTHING_COLUMNS)
    .order('created_at', { ascending: false })
    .returns<ClothingRow[]>()
  if (error) throw error
  return data.map(mapRow)
}

export interface AddClothingInput {
  photo: Blob
  category: ClothingCategory
  thickness: ClothingThickness
  seasons: Season[]
  waterproof: boolean
}

async function getChildId(userId: string): Promise<string> {
  const { data, error } = await supabase
    .from('children')
    .select('id')
    .eq('parent_id', userId)
    .maybeSingle<{ id: string }>()
  if (error) throw error
  if (!data) throw new Error('아이 설정을 먼저 완료해주세요.')
  return data.id
}

export async function addClothing(input: AddClothingInput): Promise<Clothing> {
  const userId = await requireUserId()
  const childId = await getChildId(userId)

  const imagePath = `${userId}/${childId}/${crypto.randomUUID()}.jpg`

  const { error: uploadError } = await supabase.storage
    .from(PHOTOS_BUCKET)
    .upload(imagePath, input.photo, { contentType: 'image/jpeg' })
  if (uploadError) throw uploadError

  const { data, error } = await supabase
    .from('clothes')
    .insert({
      parent_id: userId,
      child_id: childId,
      category: input.category,
      thickness: input.thickness,
      seasons: input.seasons,
      waterproof: input.waterproof,
      image_path: imagePath,
    })
    .select(CLOTHING_COLUMNS)
    .single<ClothingRow>()

  if (error) {
    // 옷 정보 없이 사진만 남는 것을 막는다.
    await supabase.storage.from(PHOTOS_BUCKET).remove([imagePath]).catch(() => undefined)
    throw error
  }

  return mapRow(data)
}

export async function deleteClothing(clothing: Clothing): Promise<void> {
  // 사진(민감 데이터)을 먼저 지운다.
  await supabase.storage.from(PHOTOS_BUCKET).remove([clothing.imagePath])
  const { error } = await supabase.from('clothes').delete().eq('id', clothing.id)
  if (error) throw error
  signedUrlCache.delete(clothing.imagePath)
}

// ---------- 사진 signed URL 캐시 ----------
// 비공개 버킷이라 매번 재발급이 필요하다. 목록을 다시 그릴 때마다 왕복하지 않도록 TTL 안에서 재사용한다.
const signedUrlCache = new Map<string, { url: string; expiresAt: number }>()

export async function getPhotoUrl(imagePath: string): Promise<string | null> {
  const cached = signedUrlCache.get(imagePath)
  if (cached && cached.expiresAt > Date.now()) return cached.url

  const { data, error } = await supabase.storage
    .from(PHOTOS_BUCKET)
    .createSignedUrl(imagePath, SIGNED_URL_TTL_SECONDS)
  if (error || !data) return null

  // 화면에 떠 있는 동안 만료되지 않도록 실제 TTL보다 여유 있게 일찍 캐시를 비운다.
  signedUrlCache.set(imagePath, {
    url: data.signedUrl,
    expiresAt: Date.now() + (SIGNED_URL_TTL_SECONDS - 60) * 1000,
  })
  return data.signedUrl
}

// ---------- 날씨 (OpenWeatherMap → Supabase Edge Function 프록시) ----------

export interface WeatherResult {
  temperatureC: number | null
  humidityPercent: number | null
  precipitationProbability: number | null
  sky: 'clear' | 'partly_cloudy' | 'cloudy' | null
  precipitationType: 'none' | 'rain' | 'rain_snow' | 'snow' | 'shower' | null
  source: 'live' | 'cache' | 'stale_cache' | 'unavailable'
}

const UNAVAILABLE_WEATHER: WeatherResult = {
  temperatureC: null,
  humidityPercent: null,
  precipitationProbability: null,
  sky: null,
  precipitationType: null,
  source: 'unavailable',
}

/**
 * Edge Function(weather-proxy)을 호출한다. OpenWeatherMap API 키는 이 요청 어디에도
 * 담기지 않는다 — Edge Function 환경변수에만 있다(CLAUDE.md 날씨 API 연동 규칙).
 * 완전 오프라인 등으로 호출 자체가 실패하면 여기서 잡아 'unavailable'로 정규화한다.
 * 계절 기본값 폴백은 이 함수를 호출하는 쪽(추천 로직, 아직 미구현)에서 적용한다.
 */
export async function getTodayWeather(lat: number, lon: number): Promise<WeatherResult> {
  try {
    const { data, error } = await supabase.functions.invoke<WeatherResult>('weather-proxy', {
      body: { lat, lon },
    })
    if (error || !data) return UNAVAILABLE_WEATHER
    return data
  } catch {
    return UNAVAILABLE_WEATHER
  }
}
