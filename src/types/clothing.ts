/**
 * 도메인 타입. supabase/migrations 의 SQL 스키마와 필드 이름(스네이크→카멜 변환 기준)을
 * 맞춰두어 repository.ts의 행 매핑이 단순해진다.
 */

export type ClothingCategory = 'top' | 'bottom' | 'outer' | 'shoes' | 'dress'
export type ClothingThickness = 'thin' | 'normal' | 'thick'
export type ClothingStatus = 'available' | 'laundry' | 'unavailable'
export type Season = 'spring' | 'summer' | 'fall' | 'winter'

export interface Clothing {
  id: string
  category: ClothingCategory
  thickness: ClothingThickness
  seasons: Season[]
  waterproof: boolean
  /** 추천에는 'available'만 사용한다 (CLAUDE.md 도메인 규칙). ClosetScreen에서 직접 바꿀 수 있다. */
  status: ClothingStatus
  /** Supabase Storage(clothes-photos 버킷) 내부 경로. 비공개 버킷이라 조회 시 signed URL을 발급한다. */
  imagePath: string
  createdAt: string
}

/** 아이 프로필. 부모 1계정 아래 여러 명 등록 가능(다자녀 프로필, CLAUDE.md 도메인 규칙). */
export interface ChildProfile {
  id: string
  nickname: string
}

/** 날씨 조회 기준 지역(가족 공통) + 자녀 목록/현재 활성 자녀. */
export interface AppSettings {
  regionLabel: string
  /** 날씨 조회용 좌표. 없으면 계절 기본값으로 폴백한다. */
  lat: number | null
  lon: number | null
  children: ChildProfile[]
  /** 현재 화면에 표시 중인 자녀. children이 비어있지 않은데 null이면 첫 번째 자녀로 폴백해서 쓴다. */
  activeChildId: string | null
  updatedAt: string
}

/** 보호자가 등록한 쇼핑몰(가족 공통, 아이별 아님). */
export interface ShoppingLink {
  id: string
  label: string
  url: string
}

/** 요일별 지정복 한 건. weekday는 JS Date.getDay()와 동일(0=일 ~ 6=토). */
export interface DressCodeEntry {
  weekday: number
  clothingId: string
}

/** 보호자가 오늘의 코디에 직접 추가한 옷. */
export interface DailyOutfitPick {
  id: string
  clothingId: string
}

export const CATEGORY_LABEL: Record<ClothingCategory, string> = {
  top: '상의',
  bottom: '하의',
  outer: '아우터',
  shoes: '신발',
  dress: '원피스/세트',
}

export const THICKNESS_LABEL: Record<ClothingThickness, string> = {
  thin: '얇음',
  normal: '보통',
  thick: '두꺼움',
}

export const SEASON_LABEL: Record<Season, string> = {
  spring: '봄',
  summer: '여름',
  fall: '가을',
  winter: '겨울',
}

export const STATUS_LABEL: Record<ClothingStatus, string> = {
  available: '입을 수 있음',
  laundry: '세탁 대기',
  unavailable: '입을 수 없음',
}

export const WEEKDAY_LABEL = ['일', '월', '화', '수', '목', '금', '토'] as const
