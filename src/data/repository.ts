import { toDateKey } from '@/lib/date'
import type {
  AppSettings,
  ChildProfile,
  Clothing,
  ClothingCategory,
  ClothingStatus,
  ClothingThickness,
  DailyOutfitPick,
  DressCodeEntry,
  Season,
  ShoppingLink,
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

// ---------- settings (지역 + 자녀 목록/활성 자녀) ----------

interface ProfileRow {
  default_lat: number | null
  default_lon: number | null
  default_region_label: string | null
  active_child_id: string | null
}

interface ChildRow {
  id: string
  nickname: string
}

export async function loadSettings(): Promise<AppSettings> {
  const userId = await requireUserId()

  const [{ data: profile, error: profileError }, { data: children, error: childrenError }] = await Promise.all([
    supabase
      .from('profiles')
      .select('default_lat, default_lon, default_region_label, active_child_id')
      .eq('id', userId)
      .maybeSingle<ProfileRow>(),
    supabase.from('children').select('id, nickname').eq('parent_id', userId).order('created_at', { ascending: true }).returns<ChildRow[]>(),
  ])

  if (profileError) throw profileError
  if (childrenError) throw childrenError

  return {
    regionLabel: profile?.default_region_label ?? '',
    lat: profile?.default_lat ?? null,
    lon: profile?.default_lon ?? null,
    children: (children ?? []).map((child) => ({ id: child.id, nickname: child.nickname })),
    activeChildId: profile?.active_child_id ?? null,
    updatedAt: new Date().toISOString(),
  }
}

export async function saveRegionSettings(input: { regionLabel: string; lat: number | null; lon: number | null }): Promise<void> {
  const userId = await requireUserId()

  // profiles 행은 회원가입 시 트리거(handle_new_user)가 이미 만들어 두므로 upsert는 사실상 갱신이다.
  const { error } = await supabase.from('profiles').upsert({
    id: userId,
    default_lat: input.lat,
    default_lon: input.lon,
    default_region_label: input.regionLabel || null,
  })
  if (error) throw error
}

// ---------- children (다자녀 프로필) ----------

export async function listChildren(): Promise<ChildProfile[]> {
  const userId = await requireUserId()
  const { data, error } = await supabase
    .from('children')
    .select('id, nickname')
    .eq('parent_id', userId)
    .order('created_at', { ascending: true })
    .returns<ChildRow[]>()
  if (error) throw error
  return data.map((row) => ({ id: row.id, nickname: row.nickname }))
}

export async function addChild(nickname: string): Promise<ChildProfile> {
  const userId = await requireUserId()

  const { data, error } = await supabase
    .from('children')
    .insert({ parent_id: userId, nickname })
    .select('id, nickname')
    .single<ChildRow>()
  if (error) throw error

  // 첫 아이라면(또는 활성 자녀가 아직 없다면) 바로 활성 자녀로 지정해 별도 전환 없이 쓸 수 있게 한다.
  const { data: profile } = await supabase.from('profiles').select('active_child_id').eq('id', userId).maybeSingle<{
    active_child_id: string | null
  }>()
  if (!profile?.active_child_id) {
    await supabase.from('profiles').update({ active_child_id: data.id }).eq('id', userId)
  }

  return { id: data.id, nickname: data.nickname }
}

export async function renameChild(childId: string, nickname: string): Promise<void> {
  const { error } = await supabase.from('children').update({ nickname }).eq('id', childId)
  if (error) throw error
}

export async function deleteChild(childId: string): Promise<void> {
  // 사진(민감 데이터)을 옷과 함께 먼저 정리한다.
  const clothes = await listClothes(childId)
  await Promise.all(clothes.map((item) => supabase.storage.from(PHOTOS_BUCKET).remove([item.imagePath])))

  const { error } = await supabase.from('children').delete().eq('id', childId)
  if (error) throw error
  // active_child_id는 FK(on delete set null)가 자동으로 비워준다. 남은 자녀로의 전환은 화면이 처리.
}

export async function setActiveChild(childId: string): Promise<void> {
  const userId = await requireUserId()
  const { error } = await supabase.from('profiles').update({ active_child_id: childId }).eq('id', userId)
  if (error) throw error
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

export async function listClothes(childId: string): Promise<Clothing[]> {
  await requireUserId()
  const { data, error } = await supabase
    .from('clothes')
    .select(CLOTHING_COLUMNS)
    .eq('child_id', childId)
    .order('created_at', { ascending: false })
    .returns<ClothingRow[]>()
  if (error) throw error
  return data.map(mapRow)
}

export interface AddClothingInput {
  childId: string
  photo: Blob
  category: ClothingCategory
  thickness: ClothingThickness
  seasons: Season[]
  waterproof: boolean
}

export async function addClothing(input: AddClothingInput): Promise<Clothing> {
  const userId = await requireUserId()

  const imagePath = `${userId}/${input.childId}/${crypto.randomUUID()}.jpg`

  const { error: uploadError } = await supabase.storage
    .from(PHOTOS_BUCKET)
    .upload(imagePath, input.photo, { contentType: 'image/jpeg' })
  if (uploadError) throw uploadError

  const { data, error } = await supabase
    .from('clothes')
    .insert({
      parent_id: userId,
      child_id: input.childId,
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

export async function updateClothingStatus(clothingId: string, status: ClothingStatus): Promise<void> {
  const { error } = await supabase.from('clothes').update({ status }).eq('id', clothingId)
  if (error) throw error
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

// ---------- 미세먼지 (에어코리아 → Supabase Edge Function 프록시, CLAUDE.md 미세먼지 API 연동 규칙) ----------

export interface AirQualityResult {
  grade: 'good' | 'moderate' | 'bad' | 'very_bad'
  pm10: number | null
  pm25: number | null
}

/**
 * air-quality-proxy Edge Function을 호출한다. 서비스키는 Edge Function 환경변수에만 있다.
 * 날씨와 달리 실패해도 계절 기본값으로 대체하지 않는다 — 근거가 없으므로 null을 돌려주고
 * 호출부(HomeScreen)가 배지를 아예 숨긴다.
 */
export async function getAirQuality(lat: number, lon: number): Promise<AirQualityResult | null> {
  try {
    const { data, error } = await supabase.functions.invoke<AirQualityResult>('air-quality-proxy', {
      body: { lat, lon },
    })
    if (error || !data) return null
    return data
  } catch {
    return null
  }
}

// ---------- 쇼핑 사이트 연동 ----------

interface ShoppingLinkRow {
  id: string
  label: string
  url: string
}

export async function listShoppingLinks(): Promise<ShoppingLink[]> {
  const userId = await requireUserId()
  const { data, error } = await supabase
    .from('shopping_links')
    .select('id, label, url')
    .eq('parent_id', userId)
    .order('created_at', { ascending: true })
    .returns<ShoppingLinkRow[]>()
  if (error) throw error
  return data
}

export async function addShoppingLink(label: string, url: string): Promise<ShoppingLink> {
  const userId = await requireUserId()
  const { data, error } = await supabase
    .from('shopping_links')
    .insert({ parent_id: userId, label, url })
    .select('id, label, url')
    .single<ShoppingLinkRow>()
  if (error) throw error
  return data
}

export async function deleteShoppingLink(id: string): Promise<void> {
  const { error } = await supabase.from('shopping_links').delete().eq('id', id)
  if (error) throw error
}

// ---------- 온도별 한마디 보호자 댓글 ----------

export async function getDailyComment(childId: string, date: Date): Promise<string | null> {
  const { data, error } = await supabase
    .from('daily_messages')
    .select('comment')
    .eq('child_id', childId)
    .eq('message_date', toDateKey(date))
    .maybeSingle<{ comment: string }>()
  if (error) throw error
  return data?.comment ?? null
}

export async function saveDailyComment(childId: string, date: Date, comment: string): Promise<void> {
  const { error } = await supabase
    .from('daily_messages')
    .upsert({ child_id: childId, message_date: toDateKey(date), comment }, { onConflict: 'child_id,message_date' })
  if (error) throw error
}

// ---------- 요일별 지정복 ----------

interface DressCodeRow {
  weekday: number
  clothing_id: string
}

export async function listDressCodeSchedule(childId: string): Promise<DressCodeEntry[]> {
  const { data, error } = await supabase
    .from('dress_code_schedule')
    .select('weekday, clothing_id')
    .eq('child_id', childId)
    .returns<DressCodeRow[]>()
  if (error) throw error
  return data.map((row) => ({ weekday: row.weekday, clothingId: row.clothing_id }))
}

export async function setDressCodeForWeekday(childId: string, weekday: number, clothingId: string): Promise<void> {
  const { error } = await supabase
    .from('dress_code_schedule')
    .upsert({ child_id: childId, weekday, clothing_id: clothingId }, { onConflict: 'child_id,weekday' })
  if (error) throw error
}

export async function clearDressCodeForWeekday(childId: string, weekday: number): Promise<void> {
  const { error } = await supabase.from('dress_code_schedule').delete().eq('child_id', childId).eq('weekday', weekday)
  if (error) throw error
}

// ---------- 오늘의 코디에 보호자가 수동으로 추가한 옷 ----------

interface DailyOutfitPickRow {
  id: string
  clothing_id: string
}

export async function listTodayPicks(childId: string, date: Date): Promise<DailyOutfitPick[]> {
  const { data, error } = await supabase
    .from('daily_outfit_picks')
    .select('id, clothing_id')
    .eq('child_id', childId)
    .eq('pick_date', toDateKey(date))
    .returns<DailyOutfitPickRow[]>()
  if (error) throw error
  return data.map((row) => ({ id: row.id, clothingId: row.clothing_id }))
}

export async function addTodayPick(childId: string, date: Date, clothingId: string): Promise<void> {
  const { error } = await supabase
    .from('daily_outfit_picks')
    .upsert(
      { child_id: childId, pick_date: toDateKey(date), clothing_id: clothingId },
      { onConflict: 'child_id,pick_date,clothing_id', ignoreDuplicates: true },
    )
  if (error) throw error
}

export async function removeTodayPick(pickId: string): Promise<void> {
  const { error } = await supabase.from('daily_outfit_picks').delete().eq('id', pickId)
  if (error) throw error
}

// ---------- 최근 착용(노출) 이력 — 반복 추천 회피용 ----------

const RECENT_HISTORY_DAYS = 3

export async function recordOutfitHistory(childId: string, date: Date, clothingIds: string[]): Promise<void> {
  if (clothingIds.length === 0) return
  const rows = clothingIds.map((clothingId) => ({ child_id: childId, worn_date: toDateKey(date), clothing_id: clothingId }))
  const { error } = await supabase
    .from('outfit_history')
    .upsert(rows, { onConflict: 'child_id,worn_date,clothing_id', ignoreDuplicates: true })
  if (error) throw error
}

/** 최근 N일(오늘 제외)간 노출된 옷 id 목록. 후보 정렬에서 후순위로 미루는 용도(제외 아님). */
export async function listRecentOutfitHistory(childId: string, date: Date): Promise<string[]> {
  const since = new Date(date)
  since.setDate(since.getDate() - RECENT_HISTORY_DAYS)

  const { data, error } = await supabase
    .from('outfit_history')
    .select('clothing_id')
    .eq('child_id', childId)
    .gte('worn_date', toDateKey(since))
    .lt('worn_date', toDateKey(date))
    .returns<{ clothing_id: string }[]>()
  if (error) throw error
  return data.map((row) => row.clothing_id)
}

/** 옷별 마지막으로 노출된 날짜(대시보드의 "오래 추천 안 된 옷" 계산용, PRD 6.2 10번). */
export async function listLastWornDates(childId: string): Promise<Map<string, string>> {
  const { data, error } = await supabase
    .from('outfit_history')
    .select('clothing_id, worn_date')
    .eq('child_id', childId)
    .order('worn_date', { ascending: false })
    .returns<{ clothing_id: string; worn_date: string }[]>()
  if (error) throw error

  const lastWorn = new Map<string, string>()
  for (const row of data) {
    if (!lastWorn.has(row.clothing_id)) lastWorn.set(row.clothing_id, row.worn_date)
  }
  return lastWorn
}
