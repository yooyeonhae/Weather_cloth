/**
 * 도메인 타입. supabase/migrations 의 SQL 스키마와 필드 이름(스네이크→카멜 변환 기준)을
 * 맞춰두어 repository.ts의 행 매핑이 단순해진다.
 */

export type ClothingCategory = 'top' | 'bottom' | 'outer' | 'shoes'
export type ClothingThickness = 'thin' | 'normal' | 'thick'
export type ClothingStatus = 'available' | 'laundry' | 'unavailable'
export type Season = 'spring' | 'summer' | 'fall' | 'winter'

export interface Clothing {
  id: string
  category: ClothingCategory
  thickness: ClothingThickness
  seasons: Season[]
  waterproof: boolean
  /** 추천에는 'available'만 사용한다 (CLAUDE.md 도메인 규칙). 상태 변경 UI는 Should 단계. */
  status: ClothingStatus
  /** Supabase Storage(clothes-photos 버킷) 내부 경로. 비공개 버킷이라 조회 시 signed URL을 발급한다. */
  imagePath: string
  createdAt: string
}

/** 아이 프로필 + 날씨 조회 기준 지역. 아이는 부모(보호자) 계정당 1명(다자녀는 제외 범위). */
export interface AppSettings {
  childNickname: string
  regionLabel: string
  /** 날씨 조회용 좌표. 없으면 계절 기본값으로 폴백한다. */
  lat: number | null
  lon: number | null
  updatedAt: string
}

export const CATEGORY_LABEL: Record<ClothingCategory, string> = {
  top: '상의',
  bottom: '하의',
  outer: '아우터',
  shoes: '신발',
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
