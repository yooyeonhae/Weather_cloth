import type { ChipOption } from '@/components/ui/ChipGroup'
import type { ClothingCategory, ClothingStatus, ClothingThickness, Season } from '@/types/clothing'

/**
 * 태깅 UI에서 쓰는 선택지. DB enum과 값이 1:1로 대응해야 한다.
 * 이모지를 함께 두는 이유: 아이가 옷장 화면을 볼 때 글자보다 그림이 먼저 읽히도록.
 */
export const CATEGORY_OPTIONS: readonly ChipOption<ClothingCategory>[] = [
  { value: 'top', label: '상의', emoji: '👕' },
  { value: 'bottom', label: '하의', emoji: '👖' },
  { value: 'outer', label: '아우터', emoji: '🧥' },
  { value: 'shoes', label: '신발', emoji: '👟' },
  { value: 'dress', label: '원피스/세트', emoji: '👗' },
]

export const THICKNESS_OPTIONS: readonly ChipOption<ClothingThickness>[] = [
  { value: 'thin', label: '얇음' },
  { value: 'normal', label: '보통' },
  { value: 'thick', label: '두꺼움' },
]

export const SEASON_OPTIONS: readonly ChipOption<Season>[] = [
  { value: 'spring', label: '봄' },
  { value: 'summer', label: '여름' },
  { value: 'fall', label: '가을' },
  { value: 'winter', label: '겨울' },
]

/** 옷장 목록의 카테고리 필터. '전체' + 카테고리 4종. */
export const FILTER_OPTIONS: readonly ChipOption<ClothingCategory | 'all'>[] = [
  { value: 'all', label: '전체', emoji: '🧺' },
  ...CATEGORY_OPTIONS,
]

export const CATEGORY_EMOJI: Record<ClothingCategory, string> = {
  top: '👕',
  bottom: '👖',
  outer: '🧥',
  shoes: '👟',
  dress: '👗',
}

export const STATUS_OPTIONS: readonly ChipOption<ClothingStatus>[] = [
  { value: 'available', label: '입을 수 있음' },
  { value: 'laundry', label: '세탁 대기' },
  { value: 'unavailable', label: '입을 수 없음' },
]
